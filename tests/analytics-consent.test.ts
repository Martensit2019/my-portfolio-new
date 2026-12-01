import { describe, expect, it } from 'vitest'
import { CONSENT_VERSION, consentRecord, readConsent } from '../shared/utils/analytics-consent'

describe('analytics consent trust boundary', () => {
  it.each([null, '', 'accepted', '{', '{}', 'true', '[]', 'null', JSON.stringify({ status: 'accepted', version: 0, chosenAt: new Date().toISOString() }), JSON.stringify({ status: 'accepted', version: CONSENT_VERSION }), JSON.stringify({ status: 'accepted', version: CONSENT_VERSION, chosenAt: 'invalid' })])('does not grant consent from %s', raw => {
    expect(readConsent(raw)).toBe('unknown')
  })
  it.each(['accepted', 'rejected'] as const)('restores a valid %s decision with no personal data', status => {
    const record = consentRecord(status)
    expect(Object.keys(record).sort()).toEqual(['chosenAt', 'status', 'version'])
    expect(readConsent(JSON.stringify(record))).toBe(status)
    expect(Number.isFinite(Date.parse(record.chosenAt))).toBe(true)
  })
})
