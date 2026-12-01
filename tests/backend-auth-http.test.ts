import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp, createEvent, defineEventHandler, toNodeListener } from 'h3'
import { z } from 'zod'
import { hashAdminPassword, verifyAdminPassword } from '../server/services/passwords'
import { assertOrigin, clientAddress, httpError, jsonBody, localRequest } from '../server/utils/http'
import { backendConfig } from '../server/config'
import { publicLeadSchema } from '../shared/schemas/leads'
import { classifyLeadFailure } from '../shared/utils/lead-errors'

describe('Пароли администратора', () => {
  it('использует соль и проверяет пароль', async () => {
    const password = 'Synthetic-Strong-Password-42'
    const first = await hashAdminPassword(password); const second = await hashAdminPassword(password)
    expect(first).not.toBe(second); expect(first).not.toContain(password)
    expect(await verifyAdminPassword(first, password)).toBe(true)
    expect(await verifyAdminPassword(first, 'wrong')).toBe(false)
  })
  it('не допускает слабый пароль при создании', async () => { await expect(hashAdminPassword('short')).rejects.toThrow() })
})
describe('Граница HTTP и доверие proxy', () => {
  const server = createServer()
  let base = ''
  beforeAll(async () => {
    const app = createApp().use(defineEventHandler(async event => {
      try { return await jsonBody(event, event.path === '/lead' ? publicLeadSchema : z.object({ text: z.string().max(100) }).strict()) } catch (error) { httpError(error) }
    }))
    server.on('request', toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address(); if (typeof address === 'object' && address) base = `http://127.0.0.1:${address.port}`
  })
  afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  it('отклоняет неподдерживаемый Content-Type и неизвестные поля', async () => {
    expect((await fetch(base, { method: 'POST', body: '{}' })).status).toBe(415)
    expect((await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"ok","status":"accepted"}' })).status).toBe(422)
  })
  it('передаёт структурированную ошибку согласия через HTTP без предложения обойти проверку', async () => {
    const response = await fetch(base + '/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ formId: 'contact-main', method: 'email', contact: 'synthetic@example.test', pagePath: '/contacts', consent: { accepted: false, version: 'test' } }) })
    expect(response.status).toBe(422)
    const data = await response.json()
    expect(data.data.code).toBe('VALIDATION'); expect(data.data.fields.consent).toBeTruthy()
    const failure = classifyLeadFailure({ status: response.status, data }, 'email')
    expect(failure.kind).toBe('consent'); expect(failure.fields.consent).toContain('согласие')
    expect(failure.message).toBe('')
  })
  it('ограничивает тело и при потоковом запросе без Content-Length', async () => {
    const body = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(JSON.stringify({ text: 'x'.repeat(20000) }))); controller.close() } })
    const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, duplex: 'half' }
    expect((await fetch(base, options as RequestInit)).status).toBe(413)
  })
  it('не доверяет подставленным proxy-заголовкам', () => {
    const request = { headers: { host: 'localhost:3000', 'x-real-ip': '203.0.113.10', 'x-forwarded-for': '203.0.113.11' }, socket: { remoteAddress: '127.0.0.1' } }
    const event = createEvent(request as Parameters<typeof createEvent>[0])
    expect(clientAddress(event, backendConfig({}))).toBe('127.0.0.1')
    expect(clientAddress(event, backendConfig({ TRUSTED_PROXY_IPS: '127.0.0.1' }))).toBe('203.0.113.10')
    expect(localRequest(event)).toBe(true)
    expect(() => assertOrigin(event, backendConfig({}))).toThrow()
    request.headers = { ...request.headers, origin: 'https://evil.example' } as typeof request.headers
    expect(() => assertOrigin(event, backendConfig({}))).toThrow()
  })
})
