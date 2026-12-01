// Only known public routes may reach an optional analytics transport.
const publicPages = new Set(['/', '/contacts', '/for-agencies', '/portfolio', '/privacy', '/consent',
  '/services/websites', '/services/automation',
  ...['turbohub', 'kep', 'galochka', 'rpabot', 'emilia', 'togreece', 'alpek', 'muztorgpro', 'pod', 'dogs', 'sudoku'].map(slug => '/portfolio/' + slug)])
export function analyticsPage(path: string): string | null {
  return publicPages.has(path) ? path : null
}
export function analyticsConfigured(enabled: unknown, id: unknown) {
  return (enabled === true || enabled === 'true') && /^\d+$/.test(String(id)) && Number.isSafeInteger(Number(id)) && Number(id) > 0
}
export function safeAnalyticsContext(value: Record<string, unknown>) {
  const pick = (key: string, allowed: string[]) => allowed.includes(String(value[key])) ? String(value[key]) : 'other'
  return {
    page: analyticsPage(String(value.page)) || '/',
    formType: pick('formType', ['lead', 'quiz']), source: pick('source', ['lead', 'quiz']),
    location: pick('location', ['form', 'lead-form', 'quiz-result', 'contacts', 'contact-section']),
    method: pick('method', ['telegram_personal', 'telegram_bot', 'max_personal', 'email']),
  }
}
