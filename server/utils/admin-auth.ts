import { timingSafeEqual } from 'node:crypto'
import { getCookie, getHeader, type H3Event } from 'h3'
import { database } from '../db'
import { authenticate } from '../services/auth'
import { backendConfig } from '../config'
import { assertOrigin } from './http'
import { ServiceError } from './errors'

export async function requireAdmin(event: H3Event) {
  if (!getCookie(event, 'portfolio-admin')) throw new ServiceError(401, 'UNAUTHORIZED', 'Войдите в административную панель.')
  if (!process.env.NUXT_SESSION_PASSWORD || process.env.NUXT_SESSION_PASSWORD.length < 32) throw new ServiceError(503, 'SESSION_CONFIGURATION', 'Авторизация пока не настроена.')
  const session = await getUserSession(event)
  const token = session.secure?.token
  if (typeof token !== 'string') throw new ServiceError(401, 'UNAUTHORIZED', 'Войдите в административную панель.')
  const admin = await authenticate(database(), token)
  if (!['GET','HEAD'].includes(event.method)) {
    assertOrigin(event, backendConfig())
    const supplied = getHeader(event, 'x-csrf-token') || ''
    const expected = session.secure?.csrf || ''
    if (!/^[a-f0-9]{64}$/.test(supplied) || typeof expected !== 'string' || supplied.length !== expected.length || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) throw new ServiceError(403, 'CSRF', 'Обновите страницу и повторите действие.')
  }
  return { ...admin, csrf: session.secure?.csrf as string }
}
