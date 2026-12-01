import { privateHeaders, httpError } from '../utils/http'
import { requireAdmin } from '../utils/admin-auth'

export default defineEventHandler(async event => {
  const url = getRequestURL(event)
  let path: string
  try { path = decodeURIComponent(url.pathname).toLowerCase() }
  catch { throw createError({ statusCode: 400, message: 'Некорректный путь запроса.' }) }
  if (path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/')) {
    privateHeaders(event)
    setResponseHeader(event, 'X-Frame-Options', 'DENY')
    setResponseHeader(event, 'Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'")
    if ((path === '/admin' || path.startsWith('/admin/')) && path !== url.pathname && ['GET', 'HEAD'].includes(event.method)) return sendRedirect(event, path + url.search, 301)
  }
  if (path.startsWith('/api/_auth/')) throw createError({ statusCode: 404, message: 'Маршрут не найден.' })
  if (path.startsWith('/api/admin/') && !(path === '/api/admin/v1/auth/login' && event.method === 'POST')) {
    try { event.context.admin = await requireAdmin(event) } catch (error) { httpError(error) }
  }
})
