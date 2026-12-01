import { CONTACT_ERROR_MESSAGES, CONSENT_REQUIRED_MESSAGE } from '../schemas/leads'

export const leadFields = ['name', 'method', 'contact', 'projectType', 'message', 'consent', 'quiz', 'form'] as const
export type LeadField = typeof leadFields[number]
export type LeadFieldErrors = Partial<Record<LeadField, string>>
export type LeadFailureKind = 'client_validation' | 'server_validation' | 'consent' | 'consent_document' | 'required' | 'contact' | 'network' | 'server' | 'unavailable' | 'rate_limit' | 'security' | 'conflict' | 'request' | 'unknown'
export interface LeadFailure {
  kind: LeadFailureKind
  origin: 'client' | 'server' | 'transport'
  fields: LeadFieldErrors
  message: string
  code: string
  status?: number
  uncertain: boolean
}
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}
export function validationFailure(fields: LeadFieldErrors, origin: 'client' | 'server' = 'client'): LeadFailure {
  const keys = Object.keys(fields)
  const kind = keys.length === 1 && keys[0] === 'consent' ? 'consent' : keys.length === 1 && keys[0] === 'contact' ? 'contact' : origin === 'client' ? 'client_validation' : 'server_validation'
  return { kind, origin, fields, message: '', code: 'VALIDATION', uncertain: false }
}
export function validationSummary(failure: LeadFailure | null): string {
  if (!failure) return ''
  return failure.message || failure.fields.form || failure.fields.quiz || (Object.keys(failure.fields).length > 1 ? 'Проверьте отмеченные поля' : '')
}
export function canOfferDirectContact(failure: LeadFailure | null): boolean {
  return !!failure && ['network', 'server', 'unavailable'].includes(failure.kind)
}
export function consentDocumentFailure(): LeadFailure {
  return { kind: 'consent_document', origin: 'client', fields: { consent: 'Не удалось загрузить документ согласия. Загрузите его повторно перед отправкой.' }, message: '', code: 'CONSENT_DOCUMENT', uncertain: false }
}
export function classifyLeadFailure(error: unknown, method: string): LeadFailure {
  const source = object(error), body = object(source.data), detail = object(body.data), response = object(source.response), cause = object(source.cause)
  const code = typeof detail.code === 'string' ? detail.code : ''
  const statusValue = response.status ?? source.statusCode ?? source.status
  const status = typeof statusValue === 'number' && statusValue > 0 ? statusValue : undefined
  const failure: LeadFailure = { kind: 'unknown', origin: status ? 'server' : 'transport', fields: {}, code, status, message: 'Не удалось подтвердить отправку заявки. Данные остались в форме. Повторите отправку; результат предыдущей попытки пока неизвестен.', uncertain: true }
  // HTTP security/rate-limit decisions take priority over untrusted response codes.
  if (status === 401 || status === 403 || ['ORIGIN', 'LOCAL_ONLY', 'CSRF', 'PRODUCTION_NOT_READY'].includes(code)) return { ...failure, kind: 'security', uncertain: false, message: 'Не удалось проверить условия безопасной отправки. Обновите страницу и повторите отправку позже.' }
  if (status === 429 || code === 'RATE_LIMIT') return { ...failure, kind: 'rate_limit', uncertain: false, message: 'Слишком много попыток. Подождите немного перед повторной отправкой.' }
  if (code === 'CONSENT_OUTDATED') return { ...failure, kind: 'consent_document', uncertain: false, fields: { consent: 'Прочитайте новую редакцию документа и подтвердите согласие повторно.' }, message: '' }
  if (['CONSENT_NOT_CONFIGURED', 'TEST_DOCUMENT', 'IMMUTABLE_DOCUMENT'].includes(code)) return { ...failure, kind: 'consent_document', uncertain: false, message: 'Документ согласия пока недоступен. Отправка станет возможна после восстановления документа.' }
  if (code === 'VALIDATION' || status === 422) {
    const fields: LeadFieldErrors = {}
    const supplied = object(detail.fields)
    const messages: Record<LeadField, string> = {
      name: 'Проверьте имя: от 2 до 80 символов или оставьте поле пустым.', method: 'Выберите доступный способ связи.',
      contact: CONTACT_ERROR_MESSAGES[method as keyof typeof CONTACT_ERROR_MESSAGES] || 'Укажите контакт для ответа.',
      projectType: 'Выберите направление из списка.', message: 'Проверьте описание: не более 2000 символов.',
      consent: CONSENT_REQUIRED_MESSAGE, quiz: 'Проверьте ответы квиза. При необходимости пройдите его заново.', form: 'Не удалось проверить данные формы. Обновите страницу и повторите отправку.',
    }
    for (const field of leadFields) if (Object.hasOwn(supplied, field)) fields[field] = messages[field]
    if (!Object.keys(fields).length) fields.form = messages.form
    return { ...validationFailure(fields, 'server'), code, status }
  }
  if (status === 409 || code === 'IDEMPOTENCY_CONFLICT') return { ...failure, kind: 'conflict', uncertain: false, message: 'Не удалось согласовать повторную отправку. Проверьте данные и отправьте заявку ещё раз.' }
  if ([400, 413, 415].includes(status || 0)) return { ...failure, kind: 'request', uncertain: false, message: 'Не удалось проверить запрос. Обновите страницу и повторите отправку.' }
  if ([502, 503, 504].includes(status || 0)) return { ...failure, kind: 'unavailable', message: 'Не удалось подтвердить отправку заявки: сервис временно недоступен. Попробуйте ещё раз немного позже или свяжитесь со мной напрямую.' }
  if (status && status >= 500) return { ...failure, kind: 'server', message: 'Не удалось подтвердить отправку заявки из-за ошибки сервера. Попробуйте ещё раз немного позже или свяжитесь со мной напрямую.' }
  if (!status && (source.name === 'FetchError' || source.name === 'AbortError' || source.name === 'TimeoutError' || source.name === 'TypeError' || cause.name === 'AbortError' || cause.name === 'TimeoutError')) return { ...failure, kind: 'network', message: 'Не удалось подтвердить отправку заявки: соединение прервалось или истекло время ожидания. Повторите отправку или свяжитесь со мной напрямую.' }
  return failure
}
