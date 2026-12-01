import { describe, expect, it, vi } from 'vitest'
import { backendConfig } from '../server/config'
import { notificationPayload,notificationText, NOTIFICATION_TEXT, TelegramNotificationService,type LeadNotification } from '../server/services/telegram'
describe('Служебный Telegram', () => {
  const config = { ...backendConfig({}), TELEGRAM_NOTIFICATION_MODE: 'real' as const, TELEGRAM_BOT_TOKEN: '123456:synthetic_test_token_not_a_real_bot_000000', TELEGRAM_ADMIN_CHAT_ID: '123' }
  it('передаёт только фиксированный текст и настройки получателя', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":true,"result":{"message_id":1,"chat":{"id":123,"type":"private"}}}'))
    await new TelegramNotificationService(config, transport).send()
    const payload = JSON.parse(String(transport.mock.calls[0]![1]?.body))
    expect(payload).toEqual({ chat_id: '123', text: NOTIFICATION_TEXT, link_preview_options: { is_disabled: true } })
  })
  it.each(['http://localhost:3000','https://localhost:3000','https://127.0.0.1:3000','https://192.168.1.1',''])('не добавляет локальную кнопку: %s', url => { expect(notificationPayload('123', url)).not.toHaveProperty('reply_markup') })
  it('кнопка не содержит query, fragment, номер или путь заявки', () => { expect(notificationPayload('123', 'https://example.test/admin/leads/secret?token=fake#x').reply_markup?.inline_keyboard[0]?.[0]?.url).toBe('https://example.test/admin/leads') })
  const lead:LeadNotification={id:'a0f35ded-e69c-4cfe-9812-dfe0637b7ef4',publicNumber:6,createdAt:'2026-12-01T08:05:56Z',serviceType:'Сайт под ключ',source:'contact_form'}
  it('не передаёт реквизиты, время, источник и идентификаторы заявки',()=>{
    expect(notificationText(lead)).toBe(NOTIFICATION_TEXT)
    expect(notificationText({...lead,serviceType:'sensitive@example.test'})).not.toContain('sensitive@example.test')
    expect(notificationText({...lead,name:'Private Name',contact:'secret@example.test',message:'Private message'}as LeadNotification)).not.toMatch(/Private|secret@example/)
  })
  it('ведёт только в список, без идентификатора заявки, токенов и query',()=>{
    const url=notificationPayload('123','https://example.test/other/path?secret=hidden#x',lead).reply_markup?.inline_keyboard[0]?.[0]?.url
    expect(url).toBe('https://example.test/admin/leads')
  })
  it('разрешает loopback-кнопку только с явным локальным разрешением',()=>{
    expect(notificationPayload('123','http://localhost:3000',lead,true).reply_markup?.inline_keyboard[0]?.[0]).toEqual({text:'Открыть заявки',url:'http://127.0.0.1:3000/admin/leads'})
    expect(notificationPayload('123','http://localhost:3000',lead)).not.toHaveProperty('reply_markup')
    expect(notificationPayload('123','http://192.168.1.1',lead,true)).not.toHaveProperty('reply_markup')
    expect(notificationPayload('123','https://user:password@example.test',lead)).not.toHaveProperty('reply_markup')
  })
  it('не использует произвольную строку в URL вместо UUID',()=>{expect(notificationPayload('123','https://example.test',{...lead,id:'other?token=hidden'}).reply_markup?.inline_keyboard[0]?.[0]?.url).toBe('https://example.test/admin/leads')})
  it('передаёт фиксированный payload через интерфейс с подставным transport',async()=>{
    const transport=vi.fn<typeof fetch>().mockResolvedValue(Response.json({ok:true,result:{message_id:1,chat:{id:123,type:'private'}}}))
    await new TelegramNotificationService({...config,APP_ENV:'development',APP_BASE_URL:'http://127.0.0.1:3000',ALLOW_LOCAL_REAL_TELEGRAM:true},transport).send(lead)
    const payload=JSON.parse(String(transport.mock.calls[0]![1]?.body))
    expect(payload.text).toBe(notificationText(lead));expect(payload.reply_markup.inline_keyboard[0][0].url).toBe('http://127.0.0.1:3000/admin/leads')
    expect(payload).not.toHaveProperty('parse_mode')
    for (const value of [lead.id, 'LEAD-000006', lead.createdAt, lead.serviceType, lead.source]) expect(JSON.stringify(payload)).not.toContain(value)
  })
  it.each(['disabled','mock'] as const)('не обращается к API в режиме %s', async mode => {
    const transport = vi.fn<typeof fetch>()
    expect(await new TelegramNotificationService({ ...config, TELEGRAM_NOTIFICATION_MODE: mode }, transport).send()).toBe(mode === 'mock' ? 'sent' : 'disabled')
    expect(transport).not.toHaveBeenCalled()
  })
  it.each([{ status: 401, code: 'AUTH', retryable: false }, { status: 403, code: 'AUTH', retryable: false }, { status: 500, code: 'UPSTREAM', retryable: true }])('безопасно обрабатывает HTTP $status', async row => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":false}', { status: row.status }))
    await expect(new TelegramNotificationService(config, transport).send()).rejects.toMatchObject({ code: row.code, retryable: row.retryable })
  })
  it('учитывает retry_after', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":false,"parameters":{"retry_after":120}}', { status: 429 }))
    await expect(new TelegramNotificationService(config, transport).send()).rejects.toMatchObject({ code: 'RATE_LIMIT', retryAfter: 120 })
  })
  it.each(['network','TimeoutError'])('не раскрывает URL/токен при %s', async name => {
    const upstream = new Error('https://api.telegram.org/botfake-secret/sendMessage'); upstream.name = name
    const transport = vi.fn<typeof fetch>().mockRejectedValue(upstream)
    const error = await new TelegramNotificationService(config, transport).send().catch(error => error as Error)
    expect(String(error)).not.toContain('fake-secret')
    expect(String(error)).not.toContain('telegram.org')
  })
})
