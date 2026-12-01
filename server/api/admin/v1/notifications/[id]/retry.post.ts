import { and, eq } from 'drizzle-orm'
import { database } from '../../../../../db'
import { notificationOutbox } from '../../../../../db/schema'
import { audit } from '../../../../../services/audit'
import { adminRoute, routeId } from '../../../../../utils/admin-route'
import { ServiceError } from '../../../../../utils/errors'
export default adminRoute(async event => {
  const id = routeId(event)
  await database().transaction(async tx => {
    const changed = await tx.update(notificationOutbox).set({ status: 'pending', attempts: 0, nextAttemptAt: new Date(), lockedUntil: null, leaseToken: null, lastErrorCode: null, updatedAt: new Date() }).where(and(eq(notificationOutbox.id, id), eq(notificationOutbox.status, 'failed'))).returning({ id: notificationOutbox.id })
    if (!changed.length) throw new ServiceError(409, 'NOT_FAILED', 'Повтор возможен только для неуспешной задачи.')
    await audit(tx, 'notification_retry', event.context.admin.userId, id)
  })
  return { success: true }
})
