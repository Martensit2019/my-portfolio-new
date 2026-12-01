import { loginSchema } from '../../../../../shared/schemas/admin'
import { database } from '../../../../db'
import { backendConfig } from '../../../../config'
import { loginAdmin } from '../../../../services/auth'
import { checkRateLimit } from '../../../../services/rate-limits'
import { assertOrigin, clientAddress, httpError, jsonBody } from '../../../../utils/http'
import { ServiceError } from '../../../../utils/errors'

export default defineEventHandler(async event => {
  try {
    const config = backendConfig()
    if (!process.env.NUXT_SESSION_PASSWORD || process.env.NUXT_SESSION_PASSWORD.length < 32) throw new ServiceError(503, 'SESSION_CONFIGURATION', 'Авторизация пока не настроена.')
    assertOrigin(event, config)
    await checkRateLimit(database(), 'login-ip', clientAddress(event, config), config.DATA_HMAC_SECRET, 10, 900)
    const input = await jsonBody(event, loginSchema)
    await checkRateLimit(database(), 'login-account', input.login, config.DATA_HMAC_SECRET, 10, 900)
    const result = await loginAdmin(database(), input.login, input.password, config)
    await replaceUserSession(event, { user: result.user, secure: { token: result.token, csrf: result.csrf } }, { maxAge: config.SESSION_TTL_SECONDS, cookie: { httpOnly: true, secure: config.APP_ENV === 'production', sameSite: 'strict', path: '/' } })
    return { user: result.user, csrfToken: result.csrf }
  } catch (error) {
    if (error instanceof ServiceError && error.status === 429) setResponseHeader(event, 'Retry-After', 900)
    httpError(error)
  }
})
