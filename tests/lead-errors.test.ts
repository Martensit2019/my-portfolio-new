import { describe, expect, it } from 'vitest'
import { classifyLeadFailure, canOfferDirectContact, validationFailure, validationSummary } from '../shared/utils/lead-errors'
const apiError = (status: number, code = '', fields = {}) => ({ response: { status }, data: { message: 'SQL token private@example.test', data: { code, fields } } })
describe('Typed form failure policy', () => {
  it.each([
    [400, '', 'request', false], [401, '', 'security', false], [403, 'VALIDATION', 'security', false],
    [409, 'IDEMPOTENCY_CONFLICT', 'conflict', false], [409, 'CONSENT_OUTDATED', 'consent_document', false],
    [422, 'VALIDATION', 'server_validation', false], [429, 'UNAVAILABLE', 'rate_limit', false],
    [500, '', 'server', true], [502, '', 'unavailable', true], [503, 'COLLECTION_DISABLED', 'unavailable', true], [504, '', 'unavailable', true],
    [503, 'CONSENT_NOT_CONFIGURED', 'consent_document', false], [503, 'TEST_DOCUMENT', 'consent_document', false], [503, 'PRODUCTION_NOT_READY', 'security', false],
  ])('HTTP %s / %s -> %s', (status, code, kind, alternatives) => {
    const failure = classifyLeadFailure(apiError(status as number, code as string), 'email')
    expect(failure.kind).toBe(kind)
    expect(canOfferDirectContact(failure)).toBe(alternatives)
    expect(JSON.stringify(failure)).not.toMatch(/SQL|token|private@example/)
  })
  it.each(['FetchError', 'AbortError', 'TimeoutError', 'TypeError'])('preserves uncertainty for transport %s', name => {
    const failure = classifyLeadFailure({ name }, 'email')
    expect(failure).toMatchObject({ kind: 'network', uncertain: true })
    expect(canOfferDirectContact(failure)).toBe(true)
  })
  it('does not turn arbitrary unknown exceptions into direct contact or expose messages', () => {
    const failure = classifyLeadFailure(new Error('SQL secret'), 'email')
    expect(failure.kind).toBe('unknown'); expect(canOfferDirectContact(failure)).toBe(false)
    expect(failure.message).not.toContain('SQL')
  })
  it('only accepts known field names and substitutes safe local messages', () => {
    const failure = classifyLeadFailure(apiError(422, 'VALIDATION', { contact: 'SQL secret', table: 'secret', consent: 'secret' }), 'email')
    expect(Object.keys(failure.fields)).toEqual(['contact', 'consent'])
    expect(failure.fields.contact).toBe('Укажите корректный адрес электронной почты')
    expect(JSON.stringify(failure)).not.toContain('secret')
  })
  it('uses inline feedback for one field and a neutral summary for several', () => {
    expect(validationSummary(validationFailure({ consent: 'Required' }))).toBe('')
    expect(validationSummary(validationFailure({ contact: 'Required' }))).toBe('')
    expect(validationSummary(validationFailure({ consent: 'Required', contact: 'Required' }))).toBe('Проверьте отмеченные поля')
    expect(canOfferDirectContact(validationFailure({ consent: 'Required' }))).toBe(false)
  })
})
