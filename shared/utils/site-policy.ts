export function canonicalOrigin(value: string): string {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('SITE_URL must use HTTP or HTTPS')
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('SITE_URL must be an origin without credentials, path, query or hash')
  return url.origin
}

export function assertPublicOrigin(value: string): string {
  const origin = canonicalOrigin(value)
  const url = new URL(origin)
  if (url.protocol !== 'https:' || !url.hostname.includes('.') || /^(localhost|127\.|0\.|10\.|192\.168\.|\[)/i.test(url.hostname) || /\.(?:localhost|invalid|test|example)$|^(?:www\.)?example\.(?:com|org|net)$/i.test(url.hostname) || /^172\.(?:1[6-9]|2\d|3[01])\./.test(url.hostname)) throw new Error('Indexing requires a confirmed public HTTPS origin')
  return origin
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}

export function sitePolicy(requestUrl: string, siteUrl: string, enabled: unknown) {
  const request = new URL(requestUrl)
  const canonical = new URL(canonicalOrigin(siteUrl))
  const ready = enabled === true || enabled === 'true'
  if (ready) assertPublicOrigin(siteUrl)
  const indexable = ready && request.origin === canonical.origin
  const sameSiteAlias = request.origin !== canonical.origin && request.hostname.replace(/^www\./, '') === canonical.hostname.replace(/^www\./, '')
  let redirect: string | undefined
  if (ready && sameSiteAlias && !request.pathname.startsWith('/api/')) {
    canonical.pathname = request.pathname
    canonical.search = request.search
    redirect = canonical.href
  }
  return { indexable, robots: indexable ? 'index, follow' : 'noindex, nofollow', redirect }
}
