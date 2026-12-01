import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEvent } from 'h3'
import { requireAdmin } from '../server/utils/admin-auth'
vi.mock('../server/db', () => ({ database: () => ({}) }))
vi.mock('../server/services/auth', () => ({ authenticate: vi.fn().mockResolvedValue({ userId: 'synthetic-user', login: 'admin', role: 'admin', sessionId: 'synthetic-session' }) }))
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
function event(headers: Record<string, string> = {}) {
  return createEvent({ url: '/api/admin/v1/leads/search', method: 'POST', headers: { host: '127.0.0.1:3000', cookie: 'portfolio-admin=synthetic-cookie', origin: 'http://127.0.0.1:3000', ...headers }, socket: { remoteAddress: '127.0.0.1' } } as Parameters<typeof createEvent>[0])
}
describe('CSRF на границе API с подставленной серверной сессией', () => {
  function setup() { vi.stubEnv('NUXT_SESSION_PASSWORD', 's'.repeat(32)); vi.stubEnv('APP_BASE_URL', 'http://127.0.0.1:3000'); vi.stubGlobal('getUserSession', vi.fn().mockResolvedValue({ secure: { token: 'synthetic-token', csrf: 'a'.repeat(64) } })) }
  it('отклоняет доступ без cookie до обращения к базе', async () => { await expect(requireAdmin(event({ cookie: '' }))).rejects.toMatchObject({ status: 401 }) })
  it.each(['', 'b'.repeat(64), 'я'.repeat(64)])('отклоняет неверный CSRF без внутренней ошибки %#', async token => { setup(); await expect(requireAdmin(event({ 'x-csrf-token': token }))).rejects.toMatchObject({ status: 403, code: 'CSRF' }) })
  it('проверяет Origin даже с корректным CSRF', async () => { setup(); await expect(requireAdmin(event({ origin: 'https://evil.example', 'x-csrf-token': 'a'.repeat(64) }))).rejects.toMatchObject({ status: 403 }) })
  it('пропускает корректный same-origin запрос после серверной аутентификации', async () => { setup(); expect(await requireAdmin(event({ 'x-csrf-token': 'a'.repeat(64) }))).toMatchObject({ login: 'admin' }) })
})
