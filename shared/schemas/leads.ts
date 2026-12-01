import { z } from 'zod'
import { isMaxProfileUrl } from '../utils/contact-links'
import { leadTypes } from '../lead-intent'
import { getQuizQuestions, getQuizRecommendation } from '../quiz'
import { isValidPhone, normalizePhone } from '../utils/phone'

export const QUIZ_VERSION = '2026-11-29-v1'
export const CONSENT_REQUIRED_MESSAGE = 'Для отправки заявки необходимо ваше согласие на обработку персональных данных'
export const CONTACT_REQUIRED_MESSAGES = {
  email: 'Введите адрес электронной почты',
  telegram: 'Введите ник в Telegram, например @username',
  phone: 'Введите номер телефона',
  max: 'Укажите ссылку на ваш профиль MAX',
} as const
export const CONTACT_ERROR_MESSAGES = {
  email: 'Укажите корректный адрес электронной почты',
  telegram: 'Укажите корректный контакт в Telegram',
  phone: 'Укажите корректный номер телефона',
  max: 'Укажите корректную ссылку на ваш профиль MAX: https://max.ru/u/…',
} as const
export const publicForms = { 'contact-main': 'contact_form', 'contact-section': 'contact_form', 'service-main': 'service_form', 'agency-main': 'contact_form', 'quiz-main': 'quiz' } as const
const normalized = (max: number) => z.string().trim().max(max, `Используйте не более ${max} символов.`).refine(value => !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), 'Недопустимые символы.') // eslint-disable-line no-control-regex
export const contactSchema = z.object({
  name: normalized(80).default('').refine(value => !value || value.length >= 2, 'Имя должно содержать не менее двух символов.'),
  method: z.enum(['email', 'phone', 'telegram', 'max']),
  contact: normalized(150),
}).superRefine((data, ctx) => {
  if (!data.contact) {
    ctx.addIssue({ code: 'custom', path: ['contact'], message: CONTACT_REQUIRED_MESSAGES[data.method] })
    return
  }
  const valid = data.method === 'email' ? z.email().safeParse(data.contact).success
    : data.method === 'phone' ? isValidPhone(data.contact)
      : data.method === 'telegram' ? /^(?:@?[a-zA-Z][a-zA-Z0-9_]{4,31}|https:\/\/t\.me\/[a-zA-Z][a-zA-Z0-9_]{4,31})$/.test(data.contact)
        : isMaxProfileUrl(data.contact)
  if (!valid && data.contact.length > 0) ctx.addIssue({ code: 'custom', path: ['contact'], message: CONTACT_ERROR_MESSAGES[data.method] })
})
export const quizSchema = z.object({ version: z.literal(QUIZ_VERSION), answers: z.array(normalized(160)).length(5) }).strict().superRefine((data, ctx) => {
  const questions = getQuizQuestions(data.answers)
  if (questions.length !== 5 || questions.some((question, i) => !question.options.includes(data.answers[i] || ''))) ctx.addIssue({ code: 'custom', path: ['answers'], message: 'Пройдите все шаги квиза заново.' })
})
export type QuizSubmission = z.infer<typeof quizSchema>
export const publicLeadSchema = z.object({
  ...contactSchema.shape,
  formId: z.enum(Object.keys(publicForms) as [keyof typeof publicForms, ...(keyof typeof publicForms)[]]),
  projectType: z.union([z.literal(''), z.enum(leadTypes)]).default(''),
  message: normalized(2000).default(''),
  pagePath: z.string().max(160).regex(/^\/(?:[a-z0-9-]+\/?)*$/),
  consent: z.object({ accepted: z.literal(true, { error: CONSENT_REQUIRED_MESSAGE }), version: normalized(80).min(1) }).strict(),
  website: z.literal('').default(''),
  quiz: quizSchema.optional(),
  utm: z.object({ source: normalized(60).optional(), medium: normalized(60).optional(), campaign: normalized(60).optional(), content: normalized(60).optional(), term: normalized(60).optional() }).strict().optional(),
}).strict().superRefine((data, ctx) => {
  const contact = contactSchema.safeParse(data)
  if (!contact.success) for (const issue of contact.error.issues) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
  if ((data.formId === 'quiz-main') !== !!data.quiz) ctx.addIssue({ code: 'custom', path: ['quiz'], message: 'Проверьте источник и ответы квиза.' })
})
export type PublicLeadInput = z.input<typeof publicLeadSchema>
export type PublicLead = z.output<typeof publicLeadSchema>
export function normalizeContact(method: PublicLead['method'], contact: string) {
  if (method === 'phone') return normalizePhone(contact)
  if (method === 'telegram') return '@' + contact.replace(/^https:\/\/t\.me\//, '').replace(/^@/, '').toLowerCase()
  return method === 'email' ? contact.toLowerCase() : contact
}
export function normalizedLead(data: PublicLead) {
  return { ...data, name: data.name.replace(/\s+/g, ' '), contact: normalizeContact(data.method, data.contact), projectType: data.quiz ? getQuizRecommendation(data.quiz.answers).projectType : data.projectType }
}
