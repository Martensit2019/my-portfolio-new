import { randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { Database } from '../db'
import { leads,notificationOutbox, notificationSettings } from '../db/schema'
import type { BackendConfig } from '../config'
import { TelegramError, TelegramNotificationService,type LeadNotification } from './telegram'

export async function processNotification(db: Database, config: BackendConfig, service = new TelegramNotificationService(config), taskId?: string) {
  const scope=taskId?sql`and id = ${taskId}::uuid`:sql``
  const [settings] = await db.select().from(notificationSettings).where(eq(notificationSettings.key, 'telegram'))
  if (config.TELEGRAM_NOTIFICATION_MODE === 'disabled' || settings?.enabled === false) {
    await db.execute(sql`update notification_outbox set status = 'disabled', processed_at = now(), updated_at = now(), locked_until = null, lease_token = null where (status = 'pending' or (status = 'processing' and locked_until < now())) ${scope}`)
    return false
  }
  // Ограниченное число попыток действует и после падения процесса во время аренды.
  await db.execute(sql`update notification_outbox set status = 'failed', last_error_code = 'LEASE_EXHAUSTED', locked_until = null, lease_token = null, updated_at = now() where status = 'processing' and locked_until < now() and attempts >= ${config.NOTIFICATION_MAX_ATTEMPTS} ${scope}`)
  const lease = randomUUID()
  const claimed = await db.execute(sql`
    update notification_outbox set status = 'processing', attempts = attempts + 1,
      locked_until = now() + interval '60 seconds', lease_token = ${lease}, updated_at = now()
    where id = (select id from notification_outbox
      where ((status = 'pending' and next_attempt_at <= now()) or (status = 'processing' and locked_until < now()))
        and attempts < ${config.NOTIFICATION_MAX_ATTEMPTS} ${scope}
      order by created_at for update skip locked limit 1)
    returning id, attempts, lead_id as "leadId"`)
  const task = claimed.rows[0] as { id: string; attempts: number;leadId:string|null } | undefined
  if (!task) return false
  try {
    let detail:LeadNotification|undefined
    if(task.leadId){
      const [lead]=await db.select({id:leads.id,publicNumber:leads.publicNumber,createdAt:leads.createdAt,serviceType:leads.serviceType,source:leads.source,processingState:leads.processingState,retentionUntil:leads.retentionUntil}).from(leads).where(eq(leads.id,task.leadId))
      if(!lead||lead.processingState!=='active'||lead.retentionUntil<=new Date()){
        await db.update(notificationOutbox).set({status:'disabled',processedAt:new Date(),lockedUntil:null,leaseToken:null,lastErrorCode:null,updatedAt:new Date()}).where(and(eq(notificationOutbox.id,task.id),eq(notificationOutbox.leaseToken,lease)))
        return true
      }
      detail={id:lead.id,publicNumber:lead.publicNumber,createdAt:lead.createdAt,serviceType:lead.serviceType,source:lead.source}
    }
    const status = await service.send(detail)
    await db.update(notificationOutbox).set({ status, processedAt: new Date(), lockedUntil: null, leaseToken: null, lastErrorCode: null, updatedAt: new Date() }).where(and(eq(notificationOutbox.id, task.id), eq(notificationOutbox.leaseToken, lease)))
  } catch (error) {
    const safe = error instanceof TelegramError ? error : new TelegramError('UPSTREAM')
    const exhausted = task.attempts >= config.NOTIFICATION_MAX_ATTEMPTS || !safe.retryable
    const delay = Math.max(safe.retryAfter, Math.min(3600, 5 * 2 ** (task.attempts - 1)))
    await db.update(notificationOutbox).set({ status: exhausted ? 'failed' : 'pending', nextAttemptAt: new Date(Date.now() + delay * 1000), lastErrorCode: safe.code, lockedUntil: null, leaseToken: null, updatedAt: new Date() }).where(and(eq(notificationOutbox.id, task.id), eq(notificationOutbox.leaseToken, lease)))
  }
  return true
}
