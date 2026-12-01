import { desc, eq } from 'drizzle-orm'
import { database } from '../../../../../db'
import { leadEvents } from '../../../../../db/schema'
import { adminRoute, routeId } from '../../../../../utils/admin-route'
export default adminRoute(async event => database().select().from(leadEvents).where(eq(leadEvents.leadId, routeId(event))).orderBy(desc(leadEvents.createdAt)))
