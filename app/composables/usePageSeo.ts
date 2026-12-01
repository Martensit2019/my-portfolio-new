import { canonicalOrigin, sitePolicy } from '#shared/utils/site-policy'
import { operator } from '#shared/legal'
export function usePageSeo(title: string, description: string, path: string, image = '/og-image.png') {
  const config = useRuntimeConfig()
  const base = canonicalOrigin(config.public.siteUrl)
  const pageTitle = /Андре[йя] Спичак/.test(title) ? title : `${title} — Андрей Спичак`
  const policy = sitePolicy(useRequestURL().href, base, config.public.siteIndexable)
  if (['/privacy', '/consent'].includes(path) && (operator.isTest || !operator.reviewed)) policy.robots = 'noindex, nofollow'
  useSeoMeta({ title: pageTitle, description, robots: policy.robots, ogTitle: pageTitle, ogDescription: description, ogType: 'website', ogLocale: 'ru_RU', ogSiteName: 'Андрей Спичак', ogUrl: base + path, ogImage: base + image, twitterCard: 'summary_large_image' })
  useHead({ link: [{ rel: 'canonical', href: base + path }] })
  const graph: Record<string, unknown>[] = [
    { '@type': 'WebSite', '@id': base + '/#website', url: base + '/', name: 'Андрей Спичак', inLanguage: 'ru-RU' },
    { '@type': 'WebPage', '@id': base + path + '#webpage', url: base + path, name: pageTitle, description, inLanguage: 'ru-RU', isPartOf: { '@id': base + '/#website' } },
  ]
  const breadcrumbs = siteBreadcrumbItems(path)
  if (breadcrumbs.length) {
    graph.push({ '@type': 'BreadcrumbList', itemListElement: breadcrumbs.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.label, item: base + (item.to || path) })) })
  }
  useJsonLd({ '@context': 'https://schema.org', '@graph': graph }, 'page-graph')
}
