import { z } from 'zod'
import { publicLeadSchema } from '../../../../shared/schemas/leads'
import { database } from '../../../db'
import { assertCollection, backendConfig } from '../../../config'
import { submitLead } from '../../../services/leads'
import { checkRateLimit } from '../../../services/rate-limits'
import { assertOrigin, clientAddress, httpError, jsonBody, localRequest } from '../../../utils/http'
import { ServiceError } from '../../../utils/errors'
import { assertPagePath } from '../../../validation/page-path'

export default defineEventHandler(async event => {
  try {
    const config = backendConfig()
    assertCollection(config, localRequest(event))
    assertOrigin(event, config)
    await checkRateLimit(database(), 'lead', clientAddress(event, config), config.DATA_HMAC_SECRET, 10, 900)
    const key = getHeader(event, 'idempotency-key')
    if (!z.uuid().safeParse(key).success) throw new ServiceError(422, 'IDEMPOTENCY_KEY', 'Обновите страницу и повторите отправку.')
    const body = await jsonBody(event, publicLeadSchema)
    assertPagePath(body)
    const result = await submitLead(database(), body, key!, config)
    setResponseStatus(event, result.replay ? 200 : 201)
    return { success: true, message: 'Заявка успешно отправлена.' }
  } catch (error) {
    if (error instanceof ServiceError && error.status === 429) setResponseHeader(event, 'Retry-After', 900)
    httpError(error)
  }
})
