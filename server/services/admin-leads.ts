import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Database, Executor } from '../db'
import { consents, consentVersions, leadEvents, leadNotes, leads, notificationOutbox } from '../db/schema'
import type { manualLeadSchema, searchSchema, updateLeadSchema } from '../../shared/schemas/admin'
import { normalizeContact } from '../../shared/schemas/leads'
import { getQuizQuestions, getQuizRecommendation } from '../../shared/quiz'
import { audit } from './audit'
import { ServiceError } from '../utils/errors'
import { assertCollection, type BackendConfig } from '../config'
import { calendarRange } from '../../shared/utils/admin-format'

export const publicNumber = (value: number) => `LEAD-${String(value).padStart(6, '0')}`
export const processingBlocked = (lead: typeof leads.$inferSelect) => lead.processingState !== 'active' || lead.retentionUntil <= new Date()
export async function lockedLead(tx: Executor, id: string) {
  const [lead] = await tx.select().from(leads).where(eq(leads.id, id)).for('update')
  if (!lead) throw new ServiceError(404, 'NOT_FOUND', 'Заявка не найдена.')
  return lead
}
export function assertProcessing(lead: typeof leads.$inferSelect) {
  if (processingBlocked(lead)) throw new ServiceError(423, 'PROCESSING_RESTRICTED', 'Обработка ограничена. Используйте раздел персональных данных.')
}
export async function searchLeads(db: Database, query: z.output<typeof searchSchema>) {
  const clauses = []
  if (query.status) clauses.push(eq(leads.status, query.status))
  if (query.source) clauses.push(eq(leads.source, query.source))
  if (query.priority) clauses.push(eq(leads.priority, query.priority))
  if (query.serviceType) clauses.push(eq(leads.serviceType, query.serviceType))
  if (query.from) clauses.push(gte(leads.createdAt, new Date(query.from)))
  if (query.to) clauses.push(lte(leads.createdAt, new Date(query.to)))
  if (query.search) {
    const needle = '%' + query.search.replace(/[\\%_]/g, '\\$&') + '%'
    clauses.push(or(ilike(leads.name, needle), ilike(leads.contact, needle), sql`('LEAD-' || lpad(${leads.publicNumber}::text, 6, '0')) ilike ${needle}`))
  }
  const where = and(...clauses)
  const order = query.sort === 'created_asc' ? [asc(leads.createdAt), asc(leads.id)] : query.sort === 'new_first' ? [sql`case when ${leads.status} = 'new' then 0 else 1 end`, desc(leads.createdAt), desc(leads.id)] : [desc(leads.createdAt), desc(leads.id)]
  const rows = await db.select({ id: leads.id, publicNumber: leads.publicNumber, name: leads.name, contact: leads.contact, preferredContactMethod: leads.preferredContactMethod, serviceType: leads.serviceType, source: leads.source, status: leads.status, priority: leads.priority, createdAt: leads.createdAt, processingState: leads.processingState, retentionUntil: leads.retentionUntil }).from(leads).where(where).orderBy(...order).limit(query.pageSize).offset((query.page - 1) * query.pageSize)
  const [count] = await db.select({ total: sql<number>`count(*)::int` }).from(leads).where(where)
  return { items: rows.map(row => ({ ...row, number: publicNumber(row.publicNumber), contact: row.processingState !== 'active' || row.retentionUntil <= new Date() ? '' : row.contact })), total: count!.total, page: query.page, pageSize: query.pageSize }
}
export async function leadDetail(db: Database, id: string, actorId: string) {
  return db.transaction(async tx => {
    const [lead] = await tx.select().from(leads).where(eq(leads.id, id))
    if (!lead) throw new ServiceError(404, 'NOT_FOUND', 'Заявка не найдена.')
    const consentRows = await tx.select({ acceptedAt: consents.acceptedAt, revokedAt: consents.revokedAt, status: consents.status, version: consentVersions.version, contentHash: consentVersions.contentHash, documentContent: consentVersions.documentContent }).from(consents).innerJoin(consentVersions, eq(consentVersions.id, consents.consentVersionId)).where(eq(consents.leadId, id))
    const blocked = processingBlocked(lead)
    const notes = blocked ? [] : await tx.select().from(leadNotes).where(eq(leadNotes.leadId, id)).orderBy(desc(leadNotes.createdAt))
    const history = await tx.select().from(leadEvents).where(eq(leadEvents.leadId, id)).orderBy(desc(leadEvents.createdAt))
    await audit(tx, 'lead_viewed', actorId, id)
    return { ...lead, contact: blocked ? '' : lead.contact, message: blocked ? '' : lead.message, quizAnswers: blocked ? null : lead.quizAnswers, utm: blocked ? {} : lead.utm, processingBlocked: blocked, number: publicNumber(lead.publicNumber), consents: consentRows, notes, history, quiz: !blocked && lead.quizAnswers ? { questions: getQuizQuestions(lead.quizAnswers.answers).map((question, i) => ({ title: question.title, answer: lead.quizAnswers!.answers[i] })), recommendation: getQuizRecommendation(lead.quizAnswers.answers).title } : null }
  })
}
export async function changeLead(db: Database, id: string, input: z.output<typeof updateLeadSchema>, actorId: string) {
  return db.transaction(async tx => {
    const lead = await lockedLead(tx, id)
    assertProcessing(lead)
    if (lead.updatedAt.toISOString() !== input.revision) throw new ServiceError(409, 'REVISION_CONFLICT', 'Заявка уже изменена. Обновите карточку.')
    const changes: Record<string, string> = {}
    if (input.status && input.status !== lead.status) { changes.statusFrom = lead.status; changes.statusTo = input.status }
    if (input.priority && input.priority !== lead.priority) { changes.priorityFrom = lead.priority; changes.priorityTo = input.priority }
    if (Object.keys(changes).length) {
      await tx.update(leads).set({ status: input.status, priority: input.priority, archivedAt: input.status === 'archived' ? new Date() : input.status ? null : undefined, updatedAt: new Date(Math.max(Date.now(), lead.updatedAt.getTime() + 1)) }).where(eq(leads.id, id))
      await tx.insert(leadEvents).values({ leadId: id, actorId, eventType: 'updated', changes })
      await audit(tx, 'lead_updated', actorId, id)
    }
    return { success: true }
  })
}
export async function saveNote(db: Database, leadId: string, actorId: string, content?: string, noteId?: string) {
  return db.transaction(async tx => {
    assertProcessing(await lockedLead(tx, leadId))
    if (noteId) {
      const target = and(eq(leadNotes.id, noteId), eq(leadNotes.leadId, leadId))
      const changed = content === undefined ? await tx.delete(leadNotes).where(target).returning({ id: leadNotes.id }) : await tx.update(leadNotes).set({ content, updatedAt: new Date() }).where(target).returning({ id: leadNotes.id })
      if (!changed.length) throw new ServiceError(404, 'NOT_FOUND', 'Заметка не найдена.')
    } else await tx.insert(leadNotes).values({ leadId, authorId: actorId, content: content! })
    const eventType = noteId ? content === undefined ? 'note_deleted' : 'note_updated' : 'note_added'
    await tx.insert(leadEvents).values({ leadId, actorId, eventType })
    await audit(tx, eventType, actorId, leadId)
    return { success: true }
  })
}
export async function manualLead(db: Database, input: z.output<typeof manualLeadSchema>, actorId: string, config: BackendConfig) {
  if (config.APP_ENV === 'production') assertCollection(config)
  return db.transaction(async tx => {
    const [lead] = await tx.insert(leads).values({ name: input.name, contact: normalizeContact(input.method, input.contact), preferredContactMethod: input.method, source: input.source, formId: 'admin-manual', pagePath: '/admin/leads', projectType: input.projectType, serviceType: input.projectType, message: input.message, legalBasis: input.legalBasis, legalEvidence: input.legalEvidence, retentionUntil: new Date(Date.now() + config.LEAD_RETENTION_DAYS * 86400000) }).returning({ id: leads.id })
    await tx.insert(leadEvents).values({ leadId: lead!.id, actorId, eventType: 'manual_created' })
    await audit(tx, 'manual_created', actorId, lead!.id)
    return lead!
  })
}
export async function dashboard(db: Database,days:7|30|90=30,now=new Date()) {
  const [stats] = await db.select({ total: sql<number>`count(*)::int`, new: sql<number>`count(*) filter (where status = 'new')::int`, viewed: sql<number>`count(*) filter (where status = 'viewed')::int`, inDiscussion: sql<number>`count(*) filter (where status = 'in_discussion')::int`, accepted: sql<number>`count(*) filter (where status = 'accepted')::int`, week: sql<number>`count(*) filter (where created_at >= now() - interval '7 days')::int`, month: sql<number>`count(*) filter (where created_at >= now() - interval '30 days')::int`, expiring: sql<number>`count(*) filter (where retention_until <= now() + interval '7 days')::int` }).from(leads)
  const sources = await db.select({ source: leads.source, count: sql<number>`count(*)::int` }).from(leads).groupBy(leads.source)
  const notifications = await db.select({ status: notificationOutbox.status, count: sql<number>`count(*)::int` }).from(notificationOutbox).groupBy(notificationOutbox.status)
  const latest = await db.select({ id: leads.id, number: leads.publicNumber, createdAt: leads.createdAt, status: leads.status,priority:leads.priority,name:leads.name,serviceType:leads.serviceType,source:leads.source }).from(leads).orderBy(desc(leads.createdAt),desc(leads.id)).limit(5)
  const range=calendarRange(days,now)
  const trend=await db.execute(sql`select to_char(d.day,'YYYY-MM-DD') as date,coalesce(c.count,0)::int as count
    from generate_series(${range.start}::date,${range.end}::date,interval '1 day') d(day)
    left join (select (created_at at time zone 'Europe/Moscow')::date as day,count(*)::int as count from leads
      where created_at >= (${range.start}::date::timestamp at time zone 'Europe/Moscow')
        and created_at < ((${range.end}::date+1)::timestamp at time zone 'Europe/Moscow') group by 1) c on c.day=d.day::date order by d.day`)
  return { stats: stats!, sources, notifications, latest: latest.map(row => ({ ...row, number: publicNumber(row.number) })),trend:trend.rows as {date:string;count:number}[],period:days,timeZone:'Europe/Moscow' }
}
