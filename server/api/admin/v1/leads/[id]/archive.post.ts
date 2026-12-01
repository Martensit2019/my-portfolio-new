import { z } from 'zod'
import { database } from '../../../../../db'
import { changeLead } from '../../../../../services/admin-leads'
import { adminRoute, routeId } from '../../../../../utils/admin-route'
import { jsonBody } from '../../../../../utils/http'
export default adminRoute(async event => {
  const input = await jsonBody(event, z.object({ revision: z.iso.datetime() }).strict())
  return changeLead(database(), routeId(event), { ...input, status: 'archived' }, event.context.admin.userId)
})
