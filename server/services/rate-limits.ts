import { createHmac } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { Database } from '../db'
import { rateLimits } from '../db/schema'
import { ServiceError } from '../utils/errors'

export async function checkRateLimit(db: Database, scope: string, identifier: string, secret: string, limit: number, windowSeconds: number) {
  if (secret.length < 32) throw new ServiceError(503, 'CONFIGURATION', 'Проверьте настройки сервера.')
  const key = createHmac('sha256', secret).update(scope + ':' + identifier).digest('hex')
  const [bucket] = await db.insert(rateLimits).values({ key, count: 1, resetAt: new Date(Date.now() + windowSeconds * 1000) }).onConflictDoUpdate({
    target: rateLimits.key,
    set: {
      count: sql`case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
      resetAt: sql`case when ${rateLimits.resetAt} <= now() then now() + ${windowSeconds} * interval '1 second' else ${rateLimits.resetAt} end`,
    },
  }).returning()
  if (bucket!.count > limit) throw new ServiceError(429, 'RATE_LIMIT', 'Слишком много попыток. Попробуйте позже.')
}
