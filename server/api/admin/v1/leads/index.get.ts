import { searchSchema } from '../../../../../shared/schemas/admin'
import { database } from '../../../../db'
import { searchLeads } from '../../../../services/admin-leads'
import { adminRoute } from '../../../../utils/admin-route'
import { ServiceError } from '../../../../utils/errors'
export default adminRoute(async event => {
  const query = searchSchema.safeParse(getQuery(event))
  if (!query.success || query.data.search) throw new ServiceError(422, 'VALIDATION', 'Используйте POST для поиска.')
  return searchLeads(database(), query.data)
})
