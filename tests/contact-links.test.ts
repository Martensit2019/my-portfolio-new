import { describe, it, expect } from 'vitest'
import { availableContacts, isMaxProfileUrl } from '../shared/utils/contact-links'
import { validateLead, deliverLead } from '../server/utils/leads'
const max = 'https://max.ru/u/test_profile'
const bot = 'https://t.me/example_test_bot'
describe('Optional contact configuration', () => {
  it.each([
    [false, null, false, null, null, null],
    [true, max, false, null, max, null],
    [true, max, true, bot, max, bot],
    [false, max, true, bot, null, bot],
    [true, 'javascript:alert(1)', true, 'https://example.org/bot', null, null],
  ])('resolves configuration %#', (enabled, personalUrl, botEnabled, url, expectedMax, expectedBot) => {
    expect(availableContacts({ max: { enabled: enabled as boolean, personalUrl: personalUrl as string | null }, telegramBot: { enabled: botEnabled as boolean, url: url as string | null } })).toEqual({ max: expectedMax, bot: expectedBot })
  })
  it.each(['http://max.ru/u/test', 'https://max.ru', 'https://max.ru.evil.org/u/test', 'https://evil@max.ru/u/test', 'https://max.ru/join/test', 'https://max.ru/u/test?data=secret', 'https://max.ru/u/test#hash', 'https://max.ru:444/u/test', '@test', 'https://max.ru/u/test/extra'])('rejects unsafe or non-profile URL %s', value => expect(isMaxProfileUrl(value)).toBe(false))
  it('validates and delivers MAX through the existing notification service', async () => {
    const lead = validateLead({ method: 'max', contact: max, consent: true })
    let message = ''
    await deliverLead(lead, { token: '123456:synthetic_test_token_not_a_real_bot_000000', chatId: '123' }, async (_url, init) => {
      message = JSON.parse(String(init?.body)).text
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1, chat: { id: 123, type: 'private' } } }))
    })
    expect(message).toContain('Поступила новая заявка')
    expect(message).not.toContain(max)
    expect(() => validateLead({ method: 'max', contact: '@test_user', consent: true })).toThrow()
  })
})
