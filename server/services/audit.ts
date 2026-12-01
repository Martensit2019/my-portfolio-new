import type { Executor } from '../db'
import { auditLogs } from '../db/schema'
export async function audit(db: Executor, action: string, actorId?: string, targetId?: string) {
  await db.insert(auditLogs).values({ action, actorId: actorId || null, targetId: targetId || null })
}
