import { z } from 'zod'
import { contactSchema } from './leads'
import { leadTypes } from '../lead-intent'
import { leadStatuses, leadPriorities, leadSources } from '../types/admin'

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, 'Введите логин').min(3, 'Логин должен содержать не менее 3 символов').max(120, 'Логин должен содержать не более 120 символов'),
  password: z.string().min(1, 'Введите пароль').max(256, 'Пароль должен содержать не более 256 символов'),
}).strict()
export const dashboardQuerySchema=z.object({days:z.coerce.number().pipe(z.union([z.literal(7),z.literal(30),z.literal(90)])).default(30)}).strict()
export const searchSchema = z.object({
  search: z.string().trim().max(150).default(''), status: z.enum(leadStatuses).optional(), source: z.enum(leadSources).optional(), priority: z.enum(leadPriorities).optional(),
  serviceType: z.enum(leadTypes).optional(), from: z.iso.datetime().optional(), to: z.iso.datetime().optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().pipe(z.union([z.literal(10), z.literal(25), z.literal(50)])).default(25),
  sort: z.enum(['new_first','created_desc','created_asc']).default('new_first'),
}).strict()
export const updateLeadSchema = z.object({ status: z.enum(leadStatuses).optional(), priority: z.enum(leadPriorities).optional(), revision: z.iso.datetime() }).strict().refine(value => value.status || value.priority, 'Нет изменений.')
export const noteSchema = z.object({ content: z.string().trim().min(1).max(4000) }).strict()
export const manualLeadSchema = z.object({
  ...contactSchema.shape, source: z.enum(leadSources).default('manual'), projectType: z.enum(leadTypes), message: z.string().trim().max(2000).default(''),
  legalBasis: z.enum(['contract','legal_obligation']), legalEvidence: z.string().trim().min(10).max(500),
}).strict().superRefine((data, ctx) => {
  const result = contactSchema.safeParse(data)
  if (!result.success) for (const issue of result.error.issues) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
})
export const privacyRequestSchema = z.object({
  leadId: z.uuid(), requestType: z.enum(['access','rectification','withdrawal','restriction','erasure']),
  identityVerification: z.string().trim().min(10).max(500), basisReview: z.string().trim().min(10).max(500), otherBasis: z.boolean(),
}).strict()
export const privacyOverviewSchema = z.object({
  openPage: z.coerce.number().int().min(1).max(100000).default(1),
  historyPage: z.coerce.number().int().min(1).max(100000).default(1),
  retentionPage: z.coerce.number().int().min(1).max(100000).default(1),
}).strict()
export const privacyActionSchema = z.object({
  action: z.enum(['complete','export','rectify','withdraw','restrict','destroy']), confirm: z.boolean().default(false),
  corrected: z.object({ ...contactSchema.shape }).strict().optional(),
  alternativeBasis: z.enum(['contract','legal_obligation']).optional(), retentionUntil: z.iso.datetime().optional(),
}).strict().superRefine((data, ctx) => {
  if (data.action === 'rectify') {
    const result = contactSchema.safeParse(data.corrected)
    if (!result.success) ctx.addIssue({ code: 'custom', path: ['corrected'], message: 'Проверьте уточнённые контактные данные.' })
  }
})
