import { createError, getHeader, getRequestIP, getRequestURL, setResponseHeader, type H3Event } from 'h3'
import { z } from 'zod'
import type { BackendConfig } from '../config'
import { ServiceError, unavailable } from './errors'
import { verifiedDevelopmentPeer } from './development-peer'

export function httpError(error: unknown): never {
  if (error instanceof ServiceError) throw createError({ statusCode: error.status, message: error.message, data: { code: error.code, fields: error.fields } })
  // Ошибки pg могут содержать SQL, адреса и значения полей. Наружу и в логи они не попадают.
  throw createError({ statusCode: 503, message: unavailable().message, data: { code: 'UNAVAILABLE' } })
}
export function peerAddress(event: H3Event) {
  const direct = getRequestIP(event)
  if (direct) return direct
  // Only Nitro's development IPC worker accepts the authenticated outer peer.
  // Production and ordinary TCP requests never trust these headers.
  if (import.meta.dev && process.env.NITRO_DEV_WORKER_ID) {
    return verifiedDevelopmentPeer(event.node.req.headers, process.env.PORTFOLIO_DEV_PROXY_SECRET || '') || 'unknown'
  }
  return 'unknown'
}
const normalizeIP = (ip: string) => ip.replace(/^::ffff:/, '')
export function clientAddress(event: H3Event, config: BackendConfig) {
  const peer = normalizeIP(peerAddress(event))
  const trusted = config.TRUSTED_PROXY_IPS.split(',').map(ip => normalizeIP(ip.trim()))
  return trusted.includes(peer) ? getHeader(event, 'x-real-ip') || peer : peer
}
export function localRequest(event: H3Event) {
  return ['127.0.0.1','::1'].includes(normalizeIP(peerAddress(event))) && ['localhost','127.0.0.1','[::1]'].includes(getRequestURL(event).hostname)
}
export function assertOrigin(event: H3Event, config: BackendConfig) {
  const origin = getHeader(event, 'origin')
  const expected = new URL(config.APP_BASE_URL).origin
  const localOrigin = config.APP_ENV !== 'production' && localRequest(event) && origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) && origin === getRequestURL(event).origin
  if (origin !== expected && !localOrigin) throw new ServiceError(403, 'ORIGIN', 'Отправляйте запрос со страницы сайта.')
  if (getHeader(event, 'sec-fetch-site') === 'cross-site') throw new ServiceError(403, 'ORIGIN', 'Запрос отклонён.')
}
export async function jsonBody<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.output<T>> {
  if (!/^application\/json(?:\s*;|$)/i.test(getHeader(event, 'content-type') || '')) throw new ServiceError(415, 'CONTENT_TYPE', 'Используйте JSON.')
  const limit = 16 * 1024
  if (Number(getHeader(event, 'content-length')) > limit) throw new ServiceError(413, 'BODY_TOO_LARGE', 'Слишком большой запрос.')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of event.node.req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > limit) throw new ServiceError(413, 'BODY_TOO_LARGE', 'Слишком большой запрос.')
    chunks.push(buffer)
  }
  let body: unknown
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw new ServiceError(400, 'INVALID_JSON', 'Не удалось прочитать запрос.') }
  const result = schema.safeParse(body)
  if (!result.success) {
    const fields: Record<string, string> = {}
    for (const issue of result.error.issues) fields[String(issue.path[0] || 'form')] ||= issue.message
    throw new ServiceError(422, 'VALIDATION', 'Проверьте отмеченные поля.', fields)
  }
  return result.data
}
export function privateHeaders(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'no-store, private')
  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow, noarchive')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
}
