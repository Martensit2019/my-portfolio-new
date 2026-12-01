import { projects } from '../../app/data/projects'
import { canonicalOrigin, sitePolicy } from '../../shared/utils/site-policy'
import { operator } from '../../shared/legal'
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const base = canonicalOrigin(String(config.public.siteUrl))
  const paths = ['/', '/portfolio', '/services/websites', '/services/automation', '/for-agencies', '/contacts', '/privacy', '/consent', ...projects.map(p => `/portfolio/${p.slug}`)]
  // A preview contains no indexable URLs. Never advertise draft legal pages.
  const eligible = sitePolicy(getRequestURL(event).href, base, config.public.siteIndexable).indexable ? paths.filter(path => !['/privacy', '/consent'].includes(path) || (!operator.isTest && operator.reviewed)) : []
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${eligible.map(path => `<url><loc>${base}${path}</loc></url>`).join('')}</urlset>`
})
