import { database } from '../../../../../db'
import { privacyOverview } from '../../../../../services/privacy'
import { adminRoute } from '../../../../../utils/admin-route'
import { privacyOverviewSchema } from '../../../../../../shared/schemas/admin'
import { ServiceError } from '../../../../../utils/errors'
export default adminRoute(async event => {
  const parsed = privacyOverviewSchema.safeParse(getQuery(event))
  if (!parsed.success) throw new ServiceError(422, 'VALIDATION', 'Проверьте номера страниц.')
  return privacyOverview(database(), parsed.data)
})
