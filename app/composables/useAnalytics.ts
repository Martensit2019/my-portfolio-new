import { CONSENT_KEY, consentRecord, type ConsentStatus } from '#shared/utils/analytics-consent'
import { analyticsConfigured, analyticsPage, safeAnalyticsContext } from '#shared/utils/analytics-policy'
import type { TelegramSource } from '~/data/site'
export const analyticsEvents = ['contact_telegram_personal_click', 'contact_telegram_bot_click', 'contact_max_personal_click', 'contact_email_click', 'hero_cta_click', 'service_websites_click', 'service_frontend_click', 'service_telegram_click', 'portfolio_case_view', 'quiz_start', 'quiz_complete', 'lead_form_open', 'lead_submit_success', 'lead_submit_error', 'telegram_contact_click', 'quiz_step_complete', 'quiz_contact_click', 'quiz_lead_submit_success'] as const
export type AnalyticsEvent = typeof analyticsEvents[number]
declare global {
  interface Window { ym?: ((id: number, action: string, ...args: unknown[]) => void) & { a?: unknown[][]; l?: number } }
}
export function useAnalytics() {
  const consent = useState<ConsentStatus>('analytics-consent', () => 'unknown')
  const ready = useState('analytics-consent-ready', () => false)
  const active = useState('analytics-counter-active', () => false)
  const settingsOpen = useState('analytics-settings-open', () => false)
  const config = useRuntimeConfig()
  const counterId = Number(config.public.metrikaId)
  const configured = analyticsConfigured(config.public.analyticsEnabled, config.public.metrikaId)
  function track(event: AnalyticsEvent, context?: { page: string; formType: 'lead' | 'quiz'; source: 'lead' | 'quiz'; location: string; method: string }) {
    if (import.meta.client && !analyticsPage(location.pathname)) return
    if (import.meta.client && configured && active.value && consent.value === 'accepted' && window.ym && analyticsEvents.includes(event)) {
      if (context) window.ym(counterId, 'reachGoal', event, safeAnalyticsContext(context))
      else window.ym(counterId, 'reachGoal', event)
    }
  }
  function setConsent(value: 'accepted' | 'rejected') {
    if (!import.meta.client) return
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(consentRecord(value))) } catch { /* Choice applies to this visit only. */ }
    consent.value = value
    settingsOpen.value = false
  }
  function trackTelegram(source: TelegramSource) {
    if (!import.meta.client || !analyticsPage(location.pathname) || !configured || !active.value || consent.value !== 'accepted') return
    // A counter failure must never interfere with a normal external link.
    try { window.ym?.(counterId, 'reachGoal', 'telegram_click', { source }) } catch { /* Navigation remains available. */ }
  }
  return { consent, ready, active, settingsOpen, configured, counterId, track, trackTelegram, setConsent }
}
