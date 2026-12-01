import { sql } from 'drizzle-orm'
import { database } from '../../db'
// Operational dependency check, separate from legal/operator production readiness.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  try {
    await database().execute(sql`select 1`)
    return { status: 'ok' }
  } catch {
    setResponseStatus(event, 503)
    return { status: 'unavailable' }
  }
})
