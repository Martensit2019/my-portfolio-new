import { manualLeadSchema } from '../../../../../shared/schemas/admin'
import { database } from '../../../../db'
import { backendConfig } from '../../../../config'
import { manualLead } from '../../../../services/admin-leads'
import { adminRoute } from '../../../../utils/admin-route'
import { jsonBody } from '../../../../utils/http'
export default adminRoute(async event => {
  const result = await manualLead(database(), await jsonBody(event, manualLeadSchema), event.context.admin.userId, backendConfig())
  setResponseStatus(event, 201)
  return result
})
