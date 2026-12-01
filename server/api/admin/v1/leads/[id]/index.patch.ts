import { updateLeadSchema } from '../../../../../../shared/schemas/admin'
import { database } from '../../../../../db'
import { changeLead } from '../../../../../services/admin-leads'
import { adminRoute, routeId } from '../../../../../utils/admin-route'
import { jsonBody } from '../../../../../utils/http'
export default adminRoute(async event => changeLead(database(), routeId(event), await jsonBody(event, updateLeadSchema), event.context.admin.userId))
