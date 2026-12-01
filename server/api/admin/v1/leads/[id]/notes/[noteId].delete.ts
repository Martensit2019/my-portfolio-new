import { database } from '../../../../../../db'
import { saveNote } from '../../../../../../services/admin-leads'
import { adminRoute, routeId } from '../../../../../../utils/admin-route'
export default adminRoute(async event => saveNote(database(), routeId(event), event.context.admin.userId, undefined, routeId(event, 'noteId')))
