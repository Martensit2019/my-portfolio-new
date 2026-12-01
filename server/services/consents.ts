import { createHash } from 'node:crypto'
import { and, eq, lte, sql } from 'drizzle-orm'
import { consentDocument, operator } from '../../shared/legal'
import type { Database, Executor } from '../db'
import { consentVersions } from '../db/schema'
import { ServiceError } from '../utils/errors'

export async function activeConsent(db: Executor) {
  const [document] = await db.select().from(consentVersions).where(and(eq(consentVersions.documentType, 'lead_consent'), eq(consentVersions.isActive, true), lte(consentVersions.effectiveFrom, new Date())))
  if (!document) throw new ServiceError(503, 'CONSENT_NOT_CONFIGURED', 'Документ согласия пока не настроен.')
  return document
}
export async function publishConsent(db: Database, retentionDays: number) {
  const content = consentDocument(retentionDays)
  const hash = createHash('sha256').update(content).digest('hex')
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(79342611)`)
    const [existing] = await tx.select().from(consentVersions).where(and(eq(consentVersions.documentType, 'lead_consent'), eq(consentVersions.version, operator.documentVersion)))
    if (existing && existing.contentHash !== hash) throw new ServiceError(409, 'IMMUTABLE_DOCUMENT', 'Текст изменился. Укажите новую версию документа в shared/legal.ts.')
    await tx.update(consentVersions).set({ isActive: false }).where(eq(consentVersions.documentType, 'lead_consent'))
    if (existing) { await tx.update(consentVersions).set({ isActive: true }).where(eq(consentVersions.id, existing.id)); return }
    await tx.insert(consentVersions).values({ version: operator.documentVersion, documentContent: content, contentHash: hash, isTest: operator.isTest, isActive: true })
  })
}
