import { describe, expect, it } from 'vitest'
import { contactSchema, publicLeadSchema, normalizeContact, CONTACT_REQUIRED_MESSAGES } from '../shared/schemas/leads'
import { formatPhoneInput, isValidPhone, normalizePhone } from '../shared/utils/phone'
import { useLeadSubmission } from '../app/composables/useLeadSubmission'

describe('Contact-specific required messages', () => {
  it.each(['email', 'telegram', 'phone', 'max'] as const)('one specific error for empty %s, including absent consent', method => {
    const result = contactSchema.safeParse({ method, contact: '  ' })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.map(issue => issue.message)).toEqual([CONTACT_REQUIRED_MESSAGES[method]])
    const submission = useLeadSubmission()
    submission.validate({ formId: 'contact-main', pagePath: '/contacts', method, contact: '', consent: { accepted: false, version: 'test' } })
    expect(submission.errors.value.contact).toBe(CONTACT_REQUIRED_MESSAGES[method])
    expect(submission.showAlternatives.value).toBe(false)
    expect(submission.errors.value.contact).not.toContain('Оставьте контакт')
  })
})
describe('Phone input, shared validation and normalization', () => {
  it.each([
    ['9991234567', '+7 (999) 123-45-67'], ['89991234567', '+7 (999) 123-45-67'],
    ['+7 (999) 123-45-67', '+7 (999) 123-45-67'], ['+442071838750', '+442071838750'],
    ['9', '+7 (9'], ['abc', ''], ['', ''],
  ])('formats %s as %s', (input, expected) => expect(formatPhoneInput(input)).toBe(expected))
  it.each(['+7 (999) 123-45-67', '89991234567', '9991234567', '+442071838750', '+14155552671'])('accepts a complete phone %s on client and server', contact => {
    expect(isValidPhone(contact)).toBe(true)
    expect(publicLeadSchema.safeParse({ formId: 'contact-main', pagePath: '/contacts', method: 'phone', contact, consent: { accepted: true, version: 'test' } }).success).toBe(true)
  })
  it.each(['', '+7', '+7 (999) 123', '+7999123456', '7999123456', '8999123456', '+799912345678', '+70000000000', '1234567', '+00000000', '+4412345678901234', 'phone +79991234567'])('rejects an incomplete/unsafe phone %s', contact => {
    expect(isValidPhone(contact)).toBe(false)
    expect(contactSchema.safeParse({ method: 'phone', contact }).success).toBe(false)
  })
  it('does not silently truncate extra pasted digits', () => {
    const formatted = formatPhoneInput('899912345678')
    expect(formatted.replace(/\D/g, '')).toBe('799912345678')
    expect(isValidPhone(formatted)).toBe(false)
  })
  it('normalizes domestic and international phones for storage', () => {
    expect(normalizePhone('8 (999) 123-45-67')).toBe('+79991234567')
    expect(normalizeContact('phone', '9991234567')).toBe('+79991234567')
    expect(normalizeContact('phone', '+44 20 7183 8750')).toBe('+442071838750')
  })
})
