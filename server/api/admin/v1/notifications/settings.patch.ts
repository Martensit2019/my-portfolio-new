import { z } from 'zod'
import { database } from '../../../../db'
import { notificationSettings } from '../../../../db/schema'
import { audit } from '../../../../services/audit'
import { adminRoute } from '../../../../utils/admin-route'
import { jsonBody } from '../../../../utils/http'
export default adminRoute(async event => {
  const { enabled } = await jsonBody(event, z.object({ enabled: z.boolean() }).strict())
  await database().transaction(async tx => {
    await tx.insert(notificationSettings).values({ key: 'telegram', enabled }).onConflictDoUpdate({ target: notificationSettings.key, set: { enabled, updatedAt: new Date() } })
    await audit(tx, enabled ? 'notifications_enabled' : 'notifications_disabled', event.context.admin.userId)
  })
  return { success: true }
})
