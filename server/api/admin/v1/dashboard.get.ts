import { database } from '../../../db'
import { dashboard } from '../../../services/admin-leads'
import { adminRoute } from '../../../utils/admin-route'
import { getQuery } from 'h3'
import { dashboardQuerySchema } from '../../../../shared/schemas/admin'
import { ServiceError } from '../../../utils/errors'
export default adminRoute(async event => {
  const parsed=dashboardQuerySchema.safeParse(getQuery(event))
  if(!parsed.success)throw new ServiceError(422,'INVALID_PERIOD','Выберите период 7, 30 или 90 дней.')
  return dashboard(database(),parsed.data.days)
})
