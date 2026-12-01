import { canonicalOrigin, sitePolicy } from '../../shared/utils/site-policy'
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  const base = canonicalOrigin(String(config.public.siteUrl))
  const policy = sitePolicy(getRequestURL(event).href, base, config.public.siteIndexable)
  // Crawlers must be able to read the noindex response; robots blocking alone does not remove indexed URLs.
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /emilia/\nDisallow: /muztorgpro/\nDisallow: /togreece/\nDisallow: /alpek/\nDisallow: /pod/\nDisallow: /dogs/\n${policy.indexable ? `Sitemap: ${base}/sitemap.xml\n` : '# Preview: all pages return X-Robots-Tag: noindex, nofollow\n'}`
})
