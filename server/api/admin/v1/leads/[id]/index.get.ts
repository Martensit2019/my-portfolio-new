import { database } from '../../../../../db'
import { leadDetail } from '../../../../../services/admin-leads'
import { adminRoute, routeId } from '../../../../../utils/admin-route'
export default adminRoute(async event => leadDetail(database(), routeId(event), event.context.admin.userId))
