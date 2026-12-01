import { privacyRequestSchema } from '../../../../../../shared/schemas/admin'
import { database } from '../../../../../db'
import { registerPrivacyRequest } from '../../../../../services/privacy'
import { adminRoute } from '../../../../../utils/admin-route'
import { jsonBody } from '../../../../../utils/http'
export default adminRoute(async event => registerPrivacyRequest(database(), await jsonBody(event, privacyRequestSchema), event.context.admin.userId))
