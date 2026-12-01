import { sql } from 'drizzle-orm'
import { pgTable, uuid, text, timestamp, integer, boolean, jsonb, bigint, index, uniqueIndex, check, pgSequence } from 'drizzle-orm/pg-core'
import { leadStatuses, leadPriorities, leadSources } from '../../shared/types/admin'
import type { QuizSubmission } from '../../shared/schemas/leads'

const id = () => uuid('id').primaryKey().defaultRandom()
const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updated = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
export const leadNumber = pgSequence('lead_number_seq')
export const users = pgTable('users', {
  id: id(), login: text('login').notNull().unique(), passwordHash: text('password_hash').notNull(), role: text('role', { enum: ['admin'] }).notNull().default('admin'),
  isActive: boolean('is_active').notNull().default(true), sessionVersion: integer('session_version').notNull().default(1), createdAt: created(), updatedAt: updated(),
}, t => [check('users_role', sql`${t.role} = 'admin'`)])
export const sessions = pgTable('sessions', {
  id: id(), userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), tokenHash: text('token_hash').notNull().unique(),
  sessionVersion: integer('session_version').notNull(), expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), createdAt: created(),
}, t => [index('sessions_expiry_idx').on(t.expiresAt)])
export const leads = pgTable('leads', {
  id: id(), publicNumber: bigint('public_number', { mode: 'number' }).notNull().default(sql`nextval('lead_number_seq')`).unique(),
  source: text('source', { enum: leadSources }).notNull(), formId: text('form_id').notNull(), name: text('name').notNull().default(''),
  contact: text('contact').notNull(), preferredContactMethod: text('preferred_contact_method', { enum: ['email', 'phone', 'telegram', 'max'] }).notNull(),
  serviceType: text('service_type').notNull().default(''), projectType: text('project_type').notNull().default(''), message: text('message').notNull().default(''),
  quizAnswers: jsonb('quiz_answers').$type<QuizSubmission>(), quizVersion: text('quiz_version'), pagePath: text('page_path').notNull(),
  utm: jsonb('utm').$type<Record<string, string>>().notNull().default({}),
  status: text('status', { enum: leadStatuses }).notNull().default('new'), priority: text('priority', { enum: leadPriorities }).notNull().default('normal'),
  processingState: text('processing_state', { enum: ['active', 'restricted'] }).notNull().default('active'),
  legalBasis: text('legal_basis', { enum: ['consent', 'contract', 'legal_obligation'] }).notNull().default('consent'),
  legalEvidence: text('legal_evidence').notNull().default(''), retentionUntil: timestamp('retention_until', { withTimezone: true }).notNull(),
  createdAt: created(), updatedAt: updated(), archivedAt: timestamp('archived_at', { withTimezone: true }),
}, t => [
  index('leads_created_idx').on(t.createdAt), index('leads_status_created_idx').on(t.status, t.createdAt), index('leads_retention_idx').on(t.retentionUntil),
  index('leads_source_idx').on(t.source), index('leads_priority_idx').on(t.priority), index('leads_service_idx').on(t.serviceType),
  check('leads_status', sql`${t.status} in ('new','viewed','contacted','in_discussion','proposal_sent','accepted','rejected','spam','archived')`),
  check('leads_priority', sql`${t.priority} in ('low','normal','high','urgent')`),
  check('leads_source', sql`${t.source} in ('contact_form','callback_form','service_form','quiz','manual','telegram','email','website_chat','max','other')`),
  check('leads_method', sql`${t.preferredContactMethod} in ('email','phone','telegram','max')`),
  check('leads_processing', sql`${t.processingState} in ('active','restricted')`),
  check('leads_basis', sql`${t.legalBasis} in ('consent','contract','legal_obligation')`),
])
export const consentVersions = pgTable('consent_versions', {
  id: id(), documentType: text('document_type').notNull().default('lead_consent'), version: text('version').notNull(), documentContent: text('document_content').notNull(),
  contentHash: text('content_hash').notNull(), effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(), createdAt: created(), isActive: boolean('is_active').notNull().default(false), isTest: boolean('is_test').notNull(),
}, t => [uniqueIndex('consent_version_unique').on(t.documentType, t.version), uniqueIndex('consent_active_unique').on(t.documentType).where(sql`${t.isActive} = true`)])
export const consents = pgTable('consents', {
  id: id(), leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }), consentVersionId: uuid('consent_version_id').notNull().references(() => consentVersions.id),
  purpose: text('purpose').notNull().default('lead_response'), collectionMethod: text('collection_method').notNull().default('separate_checkbox'), formId: text('form_id').notNull(), acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(), revokedAt: timestamp('revoked_at', { withTimezone: true }), status: text('status').notNull().default('active'),
}, t => [index('consents_lead_idx').on(t.leadId), check('consents_status', sql`${t.status} in ('active','revoked')`)])
export const leadEvents = pgTable('lead_events', {
  id: id(), leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }), actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(), changes: jsonb('changes').$type<Record<string, string>>().notNull().default({}), createdAt: created(),
}, t => [index('lead_events_lead_idx').on(t.leadId, t.createdAt)])
export const leadNotes = pgTable('lead_notes', {
  id: id(), leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }), authorId: uuid('author_id').notNull().references(() => users.id), content: text('content').notNull(), createdAt: created(), updatedAt: updated(),
}, t => [index('lead_notes_lead_idx').on(t.leadId)])
export const idempotencyKeys = pgTable('idempotency_keys', {
  key: uuid('key').primaryKey(), digest: text('digest').notNull(), leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }), createdAt: created(), expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, t => [index('idempotency_expiry_idx').on(t.expiresAt)])
export const notificationOutbox = pgTable('notification_outbox', {
  leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }),
  id: id(), eventType: text('event_type').notNull().default('lead_created'), status: text('status', { enum: ['pending','processing','sent','failed','disabled'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0), nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }), leaseToken: uuid('lease_token'), lastErrorCode: text('last_error_code'), createdAt: created(), updatedAt: updated(), processedAt: timestamp('processed_at', { withTimezone: true }),
}, t => [index('outbox_lead_idx').on(t.leadId), index('outbox_claim_idx').on(t.status, t.nextAttemptAt), check('outbox_status', sql`${t.status} in ('pending','processing','sent','failed','disabled')`), check('outbox_attempts', sql`${t.attempts} >= 0`)])
export const auditLogs = pgTable('audit_logs', {
  id: id(), actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }), action: text('action').notNull(), targetId: uuid('target_id'), createdAt: created(),
}, t => [index('audit_created_idx').on(t.createdAt)])
export const privacyRequests = pgTable('privacy_requests', {
  id: id(), leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }), requestType: text('request_type', { enum: ['access','rectification','withdrawal','restriction','erasure'] }).notNull(),
  identityVerification: text('identity_verification').notNull(), basisReview: text('basis_review').notNull(), otherBasis: boolean('other_basis').notNull().default(false),
  status: text('status', { enum: ['open','completed'] }).notNull().default('open'), actorId: uuid('actor_id').notNull().references(() => users.id), createdAt: created(), completedAt: timestamp('completed_at', { withTimezone: true }),
}, t => [index('privacy_created_idx').on(t.createdAt), check('privacy_type', sql`${t.requestType} in ('access','rectification','withdrawal','restriction','erasure')`), check('privacy_status', sql`${t.status} in ('open','completed')`)])
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(), count: integer('count').notNull(), resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
}, t => [index('rate_reset_idx').on(t.resetAt)])
export const notificationSettings = pgTable('notification_settings', {
  key: text('key').primaryKey().default('telegram'), enabled: boolean('enabled').notNull().default(true), updatedAt: updated(),
})
