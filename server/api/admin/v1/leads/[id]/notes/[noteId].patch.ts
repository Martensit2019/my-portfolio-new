import { noteSchema } from '../../../../../../../shared/schemas/admin'
import { database } from '../../../../../../db'
import { saveNote } from '../../../../../../services/admin-leads'
import { adminRoute, routeId } from '../../../../../../utils/admin-route'
import { jsonBody } from '../../../../../../utils/http'
export default adminRoute(async event => saveNote(database(), routeId(event), event.context.admin.userId, (await jsonBody(event, noteSchema)).content, routeId(event, 'noteId')))
