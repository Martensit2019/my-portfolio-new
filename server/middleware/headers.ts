import { sitePolicy } from '../../shared/utils/site-policy'
import { archiveResponseHeaders } from '../../shared/utils/archive-policy'
import { projects } from '../../app/data/projects'
const publicPaths = new Set(['/', '/portfolio', '/services/websites', '/services/automation', '/for-agencies', '/contacts', '/privacy', '/consent', ...projects.map(project => `/portfolio/${project.slug}`)])
export default defineEventHandler(event => {
  const path = getRequestURL(event).pathname
  setResponseHeaders(event, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'", ...archiveResponseHeaders(path) })
  const config = useRuntimeConfig(event)
  const policy = sitePolicy(getRequestURL(event).href, String(config.public.siteUrl), config.public.siteIndexable)
  if (!policy.indexable) setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  const normalized = path.toLowerCase().replace(/\/+$/, '') || '/'
  if (path !== normalized && publicPaths.has(normalized) && ['GET', 'HEAD'].includes(event.method)) return sendRedirect(event, normalized + getRequestURL(event).search, 301)
  if (policy.redirect && ['GET', 'HEAD'].includes(event.method)) return sendRedirect(event, policy.redirect, 301)
})
