import { privacyActionSchema } from '../../../../../../shared/schemas/admin'
import { database } from '../../../../../db'
import { performPrivacyAction } from '../../../../../services/privacy'
import { adminRoute, routeId } from '../../../../../utils/admin-route'
import { jsonBody } from '../../../../../utils/http'
export default adminRoute(async event => {
  const input = await jsonBody(event, privacyActionSchema)
  const result = await performPrivacyAction(database(), routeId(event), input, event.context.admin.userId)
  if (input.action === 'export') {
    setResponseHeader(event, 'Content-Disposition', 'attachment; filename="personal-data.json"')
    setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  }
  return result
})
