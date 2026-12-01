import { createHmac } from 'node:crypto'
import { createHash } from 'node:crypto'
import { consentDocument, operator } from '../../shared/legal'
import { and, eq, lte } from 'drizzle-orm'
import type { Database } from '../db'
import { consents, idempotencyKeys, leadEvents, leads, notificationOutbox, notificationSettings } from '../db/schema'
import { normalizedLead, publicForms, type PublicLead } from '../../shared/schemas/leads'
import type { BackendConfig } from '../config'
import { activeConsent } from './consents'
import { ServiceError } from '../utils/errors'

export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']'
  if (value && typeof value === 'object') return '{' + Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ':' + stableJson(v)).join(',') + '}'
  return JSON.stringify(value)
}
export function safeUtm(utm: PublicLead['utm'], allowed: string) {
  const values = new Set(allowed.split(',').map(v => v.trim()).filter(Boolean))
  return Object.fromEntries(Object.entries(utm || {}).filter((entry): entry is [string, string] => !!entry[1] && /^[a-z][a-z0-9_-]{0,59}$/.test(entry[1]) && !/\d{7}/.test(entry[1]) && values.has(entry[1])))
}
export async function submitLead(db: Database, input: PublicLead, key: string, config: BackendConfig) {
  const data = normalizedLead(input)
  const digest = createHmac('sha256', config.DATA_HMAC_SECRET).update(stableJson(data)).digest('hex')
  return db.transaction(async tx => {
    const now = new Date()
    await tx.delete(idempotencyKeys).where(and(eq(idempotencyKeys.key, key), lte(idempotencyKeys.expiresAt, now)))
    await tx.insert(idempotencyKeys).values({ key, digest, expiresAt: new Date(now.getTime() + config.IDEMPOTENCY_RETENTION_SECONDS * 1000) }).onConflictDoNothing()
    const [attempt] = await tx.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key)).for('update')
    if (!attempt || attempt.digest !== digest) throw new ServiceError(409, 'IDEMPOTENCY_CONFLICT', 'Данные изменились. Отправьте заявку заново.')
    if (attempt.leadId) return { replay: true, leadId: attempt.leadId }
    const document = await activeConsent(tx)
    if (document.version !== data.consent.version) throw new ServiceError(409, 'CONSENT_OUTDATED', 'Согласие обновилось. Ознакомьтесь с новым текстом и отметьте флажок повторно.', { consent: 'Нужно согласие с актуальной версией документа.' })
    if (config.APP_ENV === 'production' && (document.isTest || document.version !== operator.documentVersion || document.contentHash !== createHash('sha256').update(consentDocument(config.LEAD_RETENTION_DAYS)).digest('hex'))) throw new ServiceError(503, 'TEST_DOCUMENT', 'Приём заявок пока отключён.')
    const [lead] = await tx.insert(leads).values({
      source: publicForms[data.formId], formId: data.formId, name: data.name, contact: data.contact, preferredContactMethod: data.method,
      projectType: data.projectType, serviceType: data.projectType, message: data.message, pagePath: data.pagePath,
      quizAnswers: data.quiz || null, quizVersion: data.quiz?.version || null, utm: safeUtm(data.utm, config.UTM_ALLOWED_VALUES),
      retentionUntil: new Date(now.getTime() + config.LEAD_RETENTION_DAYS * 86400000),
    }).returning({ id: leads.id })
    await tx.insert(consents).values({ leadId: lead!.id, consentVersionId: document.id, formId: data.formId })
    await tx.insert(leadEvents).values({ leadId: lead!.id, eventType: 'created' })
    const [settings] = await tx.select().from(notificationSettings).where(eq(notificationSettings.key, 'telegram'))
    const disabled = config.TELEGRAM_NOTIFICATION_MODE === 'disabled' || settings?.enabled === false
    await tx.insert(notificationOutbox).values({ leadId: lead!.id, status: disabled ? 'disabled' : 'pending', processedAt: disabled ? now : null })
    await tx.update(idempotencyKeys).set({ leadId: lead!.id }).where(eq(idempotencyKeys.key, key))
    return { replay: false, leadId: lead!.id }
  })
}
