import { searchSchema } from '../../../../../shared/schemas/admin'
import { database } from '../../../../db'
import { searchLeads } from '../../../../services/admin-leads'
import { adminRoute } from '../../../../utils/admin-route'
import { jsonBody } from '../../../../utils/http'
export default adminRoute(async event => searchLeads(database(), await jsonBody(event, searchSchema)))
