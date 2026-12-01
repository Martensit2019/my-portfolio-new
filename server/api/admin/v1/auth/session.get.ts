import { adminRoute } from '../../../../utils/admin-route'
export default adminRoute(async event => ({ user: { id: event.context.admin.userId, login: event.context.admin.login, role: event.context.admin.role }, csrfToken: event.context.admin.csrf }))
