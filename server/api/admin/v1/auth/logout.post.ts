import { z } from 'zod'
import { database } from '../../../../db'
import { logoutAdmin } from '../../../../services/auth'
import { httpError, jsonBody } from '../../../../utils/http'
import { requireAdmin } from '../../../../utils/admin-auth'
export default defineEventHandler(async event => {
  try {
    event.context.admin ||= await requireAdmin(event)
    const { all } = await jsonBody(event, z.object({ all: z.boolean().default(false) }).strict())
    await logoutAdmin(database(), event.context.admin.sessionId, event.context.admin.userId, all)
    await clearUserSession(event)
    return { success: true }
  } catch (error) { httpError(error) }
})
