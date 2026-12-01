const archiveNames = ['emilia', 'muztorgpro', 'togreece', 'alpek', 'pod', 'dogs']
const archiveRoot = /^\/(?:emilia|muztorgpro|togreece|alpek|pod|dogs)(?:\/|$)/

export const archiveContentSecurityPolicy = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; frame-src 'none'; form-action 'none'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'"

const documentHeaders = {
  'Content-Security-Policy': archiveContentSecurityPolicy,
  'X-Robots-Tag': 'noindex, nofollow',
  'Access-Control-Allow-Origin': '*',
}

export function archiveResponseHeaders(path: string): Record<string, string> {
  if (archiveRoot.test(path)) return documentHeaders
  // Opaque sandbox origins need CORS for these public font files.
  if (path.startsWith('/archive-vendor/')) return { 'Access-Control-Allow-Origin': '*' }
  return {}
}

export const archiveRouteRules = Object.fromEntries([
  ...archiveNames.flatMap(name => [[`/${name}`, { headers: documentHeaders }], [`/${name}/**`, { headers: documentHeaders }]]),
  ['/archive-vendor/**', { headers: { 'Access-Control-Allow-Origin': '*' } }],
])
