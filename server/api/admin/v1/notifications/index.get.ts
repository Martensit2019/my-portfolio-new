import { desc, sql } from 'drizzle-orm'
import { database } from '../../../../db'
import { notificationOutbox, notificationSettings } from '../../../../db/schema'
import { backendConfig } from '../../../../config'
import { adminRoute } from '../../../../utils/admin-route'
export default adminRoute(async () => {
  const db=database(),config=backendConfig(),t=notificationOutbox
  const [settings,items,counts,processed]=await Promise.all([
    db.select({enabled:notificationSettings.enabled}).from(notificationSettings).limit(1),
    db.select({id:t.id,status:t.status,attempts:t.attempts,createdAt:t.createdAt,updatedAt:t.updatedAt,nextAttemptAt:t.nextAttemptAt,lastErrorCode:t.lastErrorCode}).from(t).orderBy(desc(t.createdAt)).limit(100),
    db.select({status:t.status,count:sql<number>`count(*)::int`}).from(t).groupBy(t.status),
    db.select({at:sql<string|null>`max(${t.processedAt})`}).from(t),
  ])
  return {mode:config.TELEGRAM_NOTIFICATION_MODE,configured:Boolean(config.TELEGRAM_BOT_TOKEN&&config.TELEGRAM_ADMIN_CHAT_ID),settings:settings[0]||{enabled:true},items,counts,lastProcessedAt:processed[0]?.at||null}
})
