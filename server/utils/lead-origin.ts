import { canonicalOrigin } from '../../shared/utils/site-policy'

export function isAllowedLeadOrigin(origin: string | undefined, siteUrl: string, extraOrigins = '', deploymentHosts: string[] = [], development = false): boolean {
  if (!origin) return false
  if (development && /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(origin)) return true
  const allowed = new Set([canonicalOrigin(siteUrl)])
  for (const candidate of extraOrigins.split(',').map(value => value.trim()).filter(Boolean)) {
    try { allowed.add(canonicalOrigin(candidate)) } catch { /* Invalid configuration never widens access. */ }
  }
  for (const host of deploymentHosts) {
    if (/^[a-z\d][a-z\d.-]*\.[a-z\d-]+$/i.test(host)) allowed.add(`https://${host.toLowerCase()}`)
  }
  return allowed.has(origin)
}
