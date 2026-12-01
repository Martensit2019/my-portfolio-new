/** Formatting is local to the input. It never checks a number using an external service. */
export function formatPhoneInput(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (!digits) return value.startsWith('+') ? '+' : ''
  // Keep explicit international numbers; the +7 mask is for Russian-format input.
  if (value.startsWith('+') && !digits.startsWith('7')) return '+' + digits
  const national = /^[78]/.test(digits) ? digits.slice(1) : digits
  let result = '+7'
  if (national) result += ' (' + national.slice(0, 3)
  if (national.length >= 3) result += ') '
  result += national.slice(3, 6)
  if (national.length > 6) result += '-' + national.slice(6, 8)
  if (national.length > 8) result += '-' + national.slice(8, 10)
  // Never silently turn a longer pasted number into a different valid number.
  if (national.length > 10) result += ' ' + national.slice(10)
  return result
}

export function isValidPhone(value: string): boolean {
  if (!/^\+?[\d\s()-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '')
  if (value.startsWith('+')) return digits.startsWith('7') ? /^7[1-9]\d{9}$/.test(digits) : /^[1-9]\d{7,14}$/.test(digits)
  return /^[78]/.test(digits) ? /^[78][1-9]\d{9}$/.test(digits) : /^[1-9]\d{9}$/.test(digits)
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (value.startsWith('+')) return '+' + digits
  if (digits.length === 11 && digits.startsWith('8')) return '+7' + digits.slice(1)
  return digits.length === 10 ? '+7' + digits : '+' + digits
}
