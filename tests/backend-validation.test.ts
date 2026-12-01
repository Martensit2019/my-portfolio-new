import { describe, expect, it } from 'vitest'
import { backendConfig, assertCollection } from '../server/config'
import { normalizedLead, publicLeadSchema, publicForms, QUIZ_VERSION } from '../shared/schemas/leads'
import { getQuizQuestions, quizEntry } from '../shared/quiz'
import { assertPagePath } from '../server/validation/page-path'
import { safeUtm, stableJson } from '../server/services/leads'
import { assertTestDatabase } from '../scripts/backend/cli'

const valid = { formId: 'contact-main', name: 'Тестовый пользователь', method: 'email', contact: 'sample@example.test', projectType: 'Сайт под ключ', message: 'Синтетическая заявка', pagePath: '/contacts', consent: { accepted: true, version: 'test-version' } }
describe('Строгий контракт заявки', () => {
  it.each(Object.keys(publicForms))('принимает существующую форму %s', formId => {
    const answers = [quizEntry.options[0]!]
    while (answers.length < 5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
    expect(publicLeadSchema.safeParse({ ...valid, formId, quiz: formId === 'quiz-main' ? { version: QUIZ_VERSION, answers } : undefined }).success).toBe(true)
  })
  it.each([{ status: 'accepted' }, { priority: 'urgent' }, { source: 'manual' }, { admin: true }, { arbitrary: {} }, { consent: false }, { consent: { accepted: false, version: 'test' } }, { method: 'email', contact: 'broken' }, { method: 'phone', contact: '+123' }, { method: 'telegram', contact: '@bad' }, { method: 'max', contact: '@anything' }, { method: 'sms' }, { message: 'x'.repeat(2001) }, { quiz: { version: QUIZ_VERSION, answers: [] } }, { website: 'bot' }, { pagePath: '/contacts?email=sample@example.test' }])('отклоняет небезопасный payload %#', extra => {
    expect(publicLeadSchema.safeParse({ ...valid, ...extra }).success).toBe(false)
  })
  it('нормализует контакт и имя, не меняя текст описания', () => {
    expect(normalizedLead(publicLeadSchema.parse({ ...valid, name: '  Тест   Пример  ', contact: ' SAMPLE@EXAMPLE.TEST ' }))).toMatchObject({ name: 'Тест Пример', contact: 'sample@example.test' })
  })
  it.each(quizEntry.options)('проверяет все вопросы ветки: %s', branch => {
    const answers = [branch]
    while (answers.length < 5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
    const input = { ...valid, formId: 'quiz-main', pagePath: '/', quiz: { version: QUIZ_VERSION, answers } }
    expect(publicLeadSchema.safeParse(input).success).toBe(true)
    expect(publicLeadSchema.safeParse({ ...input, quiz: { version: QUIZ_VERSION, answers: [...answers.slice(0, 4), 'Неизвестный ответ'] } }).success).toBe(false)
  })
  it('проверяет страницу и источник на сервере', () => {
    expect(() => assertPagePath(publicLeadSchema.parse(valid))).not.toThrow()
    expect(() => assertPagePath(publicLeadSchema.parse({ ...valid, pagePath: '/unknown' }))).toThrow()
    expect(() => assertPagePath(publicLeadSchema.parse({ ...valid, formId: 'service-main' }))).toThrow()
  })
  it('сохраняет только разрешённые неперсональные UTM-метки', () => {
    expect(safeUtm({ source: 'search', campaign: 'user@example.test', term: 'phone79991234567' }, 'search,user@example.test,phone79991234567')).toEqual({ source: 'search' })
    expect(safeUtm({ source: 'search' }, '')).toEqual({})
  })
  it('порядок ключей не влияет на digest', () => { expect(stableJson({ b: 2, a: { y: 2, x: 1 } })).toBe(stableJson({ a: { x: 1, y: 2 }, b: 2 })) })
})
describe('Fail closed и изоляция окружений', () => {
  it('приём по умолчанию выключен', () => { expect(() => assertCollection(backendConfig({}), true)).toThrow() })
  it('локальный режим требует явных флагов и loopback', () => {
    const config = backendConfig({ APP_ENV: 'development', LEAD_COLLECTION_ENABLED: 'true', ALLOW_LOCAL_TEST_LEADS: 'true', DATA_HMAC_SECRET: 's'.repeat(32) })
    expect(() => assertCollection(config, true)).not.toThrow()
    expect(() => assertCollection(config, false)).toThrow()
  })
  it('тестовые документы не разрешают production', () => {
    const config = backendConfig({ APP_ENV: 'production', LEAD_COLLECTION_ENABLED: 'true', OPERATOR_READINESS_CONFIRMED: 'true', DATA_RESIDENCY_CONFIRMED: 'true', APP_BASE_URL: 'https://example.test', DATA_HMAC_SECRET: 's'.repeat(32) })
    expect(() => assertCollection(config, true)).toThrow()
  })
  it('не требует Telegram token при mock/disabled', () => { expect(backendConfig({ TELEGRAM_NOTIFICATION_MODE: 'mock' }).TELEGRAM_BOT_TOKEN).toBe('') })
  it('отклоняет некорректные настройки', () => { expect(() => backendConfig({ NOTIFICATION_MAX_ATTEMPTS: '0' })).toThrow() })
  it('запрещает небезопасные тестовые подключения', () => {
    expect(() => assertTestDatabase('postgres://test:secret@localhost/portfolio_dev', undefined, 'portfolio_dev')).toThrow()
    expect(() => assertTestDatabase('postgres://test:secret@localhost/portfolio_test', 'postgres://other:password@localhost/portfolio_test', 'portfolio_test')).toThrow()
    expect(() => assertTestDatabase('postgres://test:secret@127.0.0.1/portfolio_test', 'postgres://other:password@localhost/portfolio_test', 'portfolio_test')).toThrow()
    expect(() => assertTestDatabase('postgres://test:secret@localhost/portfolio_test', undefined, '')).toThrow()
    expect(() => assertTestDatabase('postgres://test:secret@localhost/portfolio_test', 'postgres://app:secret@localhost/portfolio_dev', 'portfolio_test')).not.toThrow()
  })
})
