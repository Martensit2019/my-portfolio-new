export const CONSENT_VERSION = 1
export const CONSENT_KEY = `as-analytics-consent-v${CONSENT_VERSION}`
export type ConsentStatus = 'unknown' | 'accepted' | 'rejected'
export interface ConsentRecord {
  status: Exclude<ConsentStatus, 'unknown'>
  version: number
  chosenAt: string
}
export function readConsent(raw: string | null): ConsentStatus {
  try {
    const value = JSON.parse(raw || 'null') as Partial<ConsentRecord> | null
    if (value?.version === CONSENT_VERSION && (value.status === 'accepted' || value.status === 'rejected') && typeof value.chosenAt === 'string' && Number.isFinite(Date.parse(value.chosenAt))) return value.status
  } catch { /* Invalid or obsolete records never grant consent. */ }
  return 'unknown'
}
export function consentRecord(status: ConsentRecord['status']): ConsentRecord {
  return { status, version: CONSENT_VERSION, chosenAt: new Date().toISOString() }
}
