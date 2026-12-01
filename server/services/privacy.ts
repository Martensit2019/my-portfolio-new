import { and, desc, eq, lte, sql, getTableColumns } from 'drizzle-orm'
import type { z } from 'zod'
import type { Database } from '../db'
import { auditLogs, consents, consentVersions, idempotencyKeys, leadEvents, leadNotes, leads, notificationOutbox, privacyRequests, rateLimits, sessions } from '../db/schema'
import { privacyOverviewSchema, type privacyActionSchema, type privacyRequestSchema } from '../../shared/schemas/admin'
import type { BackendConfig } from '../config'
import { normalizeContact } from '../../shared/schemas/leads'
import { audit } from './audit'
import { lockedLead } from './admin-leads'
import { ServiceError } from '../utils/errors'

export async function registerPrivacyRequest(db: Database, input: z.output<typeof privacyRequestSchema>, actorId: string) {
  return db.transaction(async tx => {
    await lockedLead(tx, input.leadId)
    const [request] = await tx.insert(privacyRequests).values({ ...input, actorId }).returning({ id: privacyRequests.id })
    await audit(tx, 'privacy_request_registered', actorId, request!.id)
    return request!
  })
}
export async function performPrivacyAction(db: Database, requestId: string, input: z.output<typeof privacyActionSchema>, actorId: string) {
  return db.transaction(async tx => {
    const [request] = await tx.select().from(privacyRequests).where(eq(privacyRequests.id, requestId)).for('update')
    if (!request || !request.leadId) throw new ServiceError(404, 'NOT_FOUND', 'Запрос или данные не найдены.')
    if (request.status !== 'open') throw new ServiceError(409, 'REQUEST_CLOSED', 'Запрос уже закрыт.')
    const lead = await lockedLead(tx, request.leadId)
    const expected = { access: ['export','complete'], rectification: ['rectify','complete'], withdrawal: ['withdraw','destroy','complete'], restriction: ['restrict','complete'], erasure: ['restrict','destroy','complete'] }
    if (!expected[request.requestType].includes(input.action)) throw new ServiceError(422, 'WRONG_REQUEST_TYPE', 'Действие не соответствует типу запроса.')
    if (input.action !== 'export' && !input.confirm) throw new ServiceError(422, 'CONFIRMATION_REQUIRED', 'Подтвердите действие.')
    if (input.action === 'export') {
      await audit(tx, 'privacy_export', actorId, lead.id)
      return {
        lead,
        notes: await tx.select({ content: leadNotes.content, createdAt: leadNotes.createdAt, updatedAt: leadNotes.updatedAt }).from(leadNotes).where(eq(leadNotes.leadId, lead.id)),
        consents: await tx.select({ acceptedAt: consents.acceptedAt, revokedAt: consents.revokedAt, version: consentVersions.version, document: consentVersions.documentContent }).from(consents).innerJoin(consentVersions, eq(consentVersions.id, consents.consentVersionId)).where(eq(consents.leadId, lead.id)),
        history: await tx.select({ eventType: leadEvents.eventType, changes: leadEvents.changes, createdAt: leadEvents.createdAt }).from(leadEvents).where(eq(leadEvents.leadId, lead.id)),
      }
    }
    if (input.action === 'rectify') {
      const corrected = input.corrected!
      await tx.update(leads).set({ name: corrected.name, contact: normalizeContact(corrected.method, corrected.contact), preferredContactMethod: corrected.method, updatedAt: new Date() }).where(eq(leads.id, lead.id))
      // Заметки могут содержать прежние контакты: удаляем их при уточнении, без копии старых значений.
      await tx.delete(leadNotes).where(eq(leadNotes.leadId, lead.id))
      await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.leadId, lead.id))
    }
    if (input.action === 'withdraw' || input.action === 'restrict') {
      if (input.action === 'withdraw') {
        await tx.update(consents).set({ status: 'revoked', revokedAt: new Date() }).where(and(eq(consents.leadId, lead.id), eq(consents.status, 'active')))
        if (request.otherBasis) {
          if (!input.alternativeBasis || !input.retentionUntil || new Date(input.retentionUntil) <= new Date()) throw new ServiceError(422, 'BASIS_REQUIRED', 'Укажите подтверждённое иное основание и срок хранения.')
          await tx.update(leads).set({ legalBasis: input.alternativeBasis, legalEvidence: request.basisReview, retentionUntil: new Date(input.retentionUntil) }).where(eq(leads.id, lead.id))
        }
      }
      await tx.update(leads).set({ processingState: 'restricted', updatedAt: new Date() }).where(eq(leads.id, lead.id))
    }
    if (input.action === 'destroy') {
      if (request.otherBasis) throw new ServiceError(409, 'OTHER_LEGAL_BASIS', 'Отмечено иное правовое основание хранения. Уничтожение требует отдельной проверки.')
      // Удаляем основную запись, заметки, ответы, согласия, историю и digest по FK cascade.
      await tx.update(privacyRequests).set({ identityVerification: 'Личность и полномочия проверены. Реквизиты проверки удалены.', basisReview: 'Основания проверены. Данные уничтожены.', status: 'completed', completedAt: new Date() }).where(eq(privacyRequests.leadId, lead.id))
      await tx.delete(leads).where(eq(leads.id, lead.id))
      await audit(tx, 'privacy_destroyed', actorId, lead.id)
      return { success: true }
    }
    if (input.action !== 'complete') await tx.insert(leadEvents).values({ leadId: lead.id, actorId, eventType: 'privacy_' + input.action })
    await tx.update(privacyRequests).set({ status: 'completed', completedAt: new Date() }).where(eq(privacyRequests.id, requestId))
    await audit(tx, 'privacy_' + input.action, actorId, lead.id)
    return { success: true }
  })
}
export async function privacyOverview(db: Database, input: z.output<typeof privacyOverviewSchema> = privacyOverviewSchema.parse({})) {
  const pageSize = 25, now = new Date(), horizon = new Date(now.getTime() + 7 * 86400000)
  // Independent pages prevent completed history from hiding older active requests.
  const [counts] = await db.select({ open: sql<number>`count(*) filter (where ${privacyRequests.status} = 'open')::int`, completed: sql<number>`count(*) filter (where ${privacyRequests.status} = 'completed')::int` }).from(privacyRequests)
  const [retention] = await db.select({ total: sql<number>`count(*)::int`, expired: sql<number>`count(*) filter (where ${leads.retentionUntil} <= ${now})::int` }).from(leads).where(lte(leads.retentionUntil, horizon))
  const requestPage = (status: 'open' | 'completed', page: number) => db.select({ ...getTableColumns(privacyRequests), number: leads.publicNumber }).from(privacyRequests).leftJoin(leads, eq(leads.id, privacyRequests.leadId)).where(eq(privacyRequests.status, status)).orderBy(status === 'open' ? privacyRequests.createdAt : desc(privacyRequests.createdAt), privacyRequests.id).limit(pageSize).offset((page - 1) * pageSize)
  const open = await requestPage('open', input.openPage), history = await requestPage('completed', input.historyPage)
  const expiring = await db.select({ id: leads.id, number: leads.publicNumber, retentionUntil: leads.retentionUntil, processingState: leads.processingState, legalBasis: leads.legalBasis }).from(leads).where(lte(leads.retentionUntil, horizon)).orderBy(leads.retentionUntil, leads.id).limit(pageSize).offset((input.retentionPage - 1) * pageSize)
  return { requests: [...open, ...history], expiring, pageSize, pages: input, counts: { open: counts!.open, completed: counts!.completed, expiring: retention!.total, expired: retention!.expired } }
}
export async function maintenance(db: Database, config: BackendConfig, apply = false) {
  const now = new Date()
  const [counts] = await db.select({ expired: sql<number>`count(*)::int` }).from(leads).where(lte(leads.retentionUntil, now))
  if (!apply) return { dryRun: true, expiredLeads: counts!.expired }
  await db.transaction(async tx => {
    const changed = await tx.update(leads).set({ processingState: 'restricted', updatedAt: now }).where(and(lte(leads.retentionUntil, now), eq(leads.processingState, 'active'))).returning({ id: leads.id })
    for (const lead of changed) await tx.insert(leadEvents).values({ leadId: lead.id, eventType: 'retention_expired' })
    await tx.delete(idempotencyKeys).where(lte(idempotencyKeys.expiresAt, now))
    await tx.delete(rateLimits).where(lte(rateLimits.resetAt, now))
    await tx.delete(sessions).where(lte(sessions.expiresAt, now))
    await tx.delete(notificationOutbox).where(and(sql`${notificationOutbox.status} in ('sent','disabled','failed')`, lte(notificationOutbox.updatedAt, new Date(now.getTime() - config.NOTIFICATION_RETENTION_DAYS * 86400000))))
    // Следы уничтожения должны переживать самое старое доступное резервное копирование.
    await tx.delete(auditLogs).where(and(sql`${auditLogs.action} <> 'privacy_destroyed'`, lte(auditLogs.createdAt, new Date(now.getTime() - config.AUDIT_RETENTION_DAYS * 86400000))))
  })
  return { dryRun: false, restricted: counts!.expired }
}
