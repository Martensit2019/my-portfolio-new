import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, sql } from 'drizzle-orm'
import type { Database } from '../db'
import { sessions, users } from '../db/schema'
import type { BackendConfig } from '../config'
import { DUMMY_PASSWORD_HASH, verifyAdminPassword } from './passwords'
import { audit } from './audit'
import { ServiceError } from '../utils/errors'

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
export async function loginAdmin(db: Database, login: string, password: string, config: BackendConfig) {
  const [user] = await db.select().from(users).where(eq(users.login, login))
  const valid = await verifyAdminPassword(user?.passwordHash || DUMMY_PASSWORD_HASH, password)
  if (!user || !valid || !user.isActive) {
    await audit(db, 'login_failed')
    throw new ServiceError(401, 'INVALID_CREDENTIALS', 'Неверный логин или пароль.')
  }
  const token = randomBytes(32).toString('hex')
  const csrf = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + config.SESSION_TTL_SECONDS * 1000)
  await db.transaction(async tx => {
    await tx.insert(sessions).values({ userId: user.id, tokenHash: tokenHash(token), sessionVersion: user.sessionVersion, expiresAt })
    await audit(tx, 'login', user.id)
  })
  return { user: { id: user.id, login: user.login, role: user.role }, token, csrf, expiresAt }
}
export async function authenticate(db: Database, token: string) {
  const [row] = await db.select({ userId: users.id, login: users.login, role: users.role, sessionId: sessions.id }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date()), eq(users.isActive, true), eq(users.role, 'admin'), eq(users.sessionVersion, sessions.sessionVersion)))
  if (!row) throw new ServiceError(401, 'UNAUTHORIZED', 'Войдите в административную панель.')
  return row
}
export async function logoutAdmin(db: Database, sessionId: string, userId: string, all = false) {
  await db.transaction(async tx => {
    if (all) {
      await tx.update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1`, updatedAt: new Date() }).where(eq(users.id, userId))
      await tx.delete(sessions).where(eq(sessions.userId, userId))
    } else await tx.delete(sessions).where(eq(sessions.id, sessionId))
    await audit(tx, all ? 'sessions_revoked' : 'logout', userId)
  })
}
