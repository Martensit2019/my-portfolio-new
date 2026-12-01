import { describe, it, expect, vi } from 'vitest'
import { deliverLead, validateLead, LeadError } from '../server/utils/leads'
import { LeadRateLimiter } from '../server/utils/rate-limit'
const valid = { name: 'Тест', method: 'telegram', contact: '@test_user', consent: true, projectType: 'Сайт', message: 'Служебные данные теста', website: '' }
describe('Валидация заявки', () => {
  it('принимает заявку без имени, но проверяет выбранный контакт и согласие', () => {
    expect(validateLead({ ...valid, name: '' }).name).toBe('')
    expect(validateLead({ ...valid, name: undefined }).name).toBe('')
    expect(() => validateLead({ ...valid, name: '', contact: '' })).toThrow(LeadError)
    expect(() => validateLead({ ...valid, name: '', consent: false })).toThrow(LeadError)
  })
  it('принимает только один выбранный контакт', () => { expect(validateLead(valid).contact).toBe('@test_user'); expect(validateLead({ ...valid, method: 'email', contact: 'test@example.com' }).method).toBe('email'); expect(validateLead({ ...valid, method: 'phone', contact: '+7 (999) 123-45-67' }).method).toBe('phone') })
  it.each([{}, [], null, { ...valid, consent: false }, { ...valid, consent: 'true' }, { ...valid, name: 'Я' }, { ...valid, contact: '@bad' }, { ...valid, method: 'email', contact: 'broken' }, { ...valid, method: 'phone', contact: '-------' }, { ...valid, method: 'sms' }, { ...valid, message: 'x'.repeat(2001) }, { ...valid, name: 'x'.repeat(81) }, { ...valid, website: 'spam' }])('отклоняет некорректные данные %#', (input) => { expect(() => validateLead(input)).toThrow(LeadError) })
})
describe('Реальная доставка с мокированным внешним API', () => {
  it('возвращается только после Telegram ok:true, без HTML parse_mode', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ ok: true, result: { message_id: 1, chat: { id: 123, type: 'private' } } })))
    await deliverLead(validateLead(valid), { token: '123456:synthetic_test_token_not_a_real_bot_000000', chatId: '123' }, transport)
    const body = JSON.parse(transport.mock.calls[0]![1]!.body as string)
    expect(body.text).toContain('Поступила новая заявка'); expect(body.text).not.toContain('@test_user'); expect(body).not.toHaveProperty('parse_mode'); expect(body.chat_id).toBe('123')
  })
  it('без ключей не обращается во внешний API', async () => {
    const transport = vi.fn<typeof fetch>()
    await expect(deliverLead(validateLead(valid), { token: '', chatId: '' }, transport)).rejects.toMatchObject({ status: 503 })
    expect(transport).not.toHaveBeenCalled()
  })
  it.each([{ status: 200, ok: false }, { status: 429, ok: false }, { status: 500, ok: true }])('не маскирует отказ Telegram %#', async ({ status, ok }) => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ ok }), { status }))
    await expect(deliverLead(validateLead(valid), { token: '123456:synthetic_test_token_not_a_real_bot_000000', chatId: '123' }, transport)).rejects.toMatchObject({ status: 502 })
  })
  it('обрабатывает обрыв связи', async () => {
    const transport = vi.fn<typeof fetch>().mockRejectedValue(new Error('network_error'))
    await expect(deliverLead(validateLead(valid), { token: '123456:synthetic_test_token_not_a_real_bot_000000', chatId: '123' }, transport)).rejects.toMatchObject({ status: 502 })
  })
})
describe('Ограничение частоты', () => {
  it('отдельный лимит на адрес и восстановление после окна', () => {
    const limiter = new LeadRateLimiter(2, 60000, 'test')
    expect(limiter.check('a', 1000).allowed).toBe(true); expect(limiter.check('a', 1001).allowed).toBe(true)
    expect(limiter.check('a', 1002)).toEqual({ allowed: false, retryAfter: 60 })
    expect(limiter.check('b', 1002).allowed).toBe(true); expect(limiter.check('a', 61000).allowed).toBe(true)
  })
})
