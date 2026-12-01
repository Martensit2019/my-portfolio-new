import { analyticsEvents, type AnalyticsEvent } from '~/composables/useAnalytics'
import { CONSENT_KEY, readConsent } from '#shared/utils/analytics-consent'
import { analyticsPage } from '#shared/utils/analytics-policy'

import { clearMetrikaStorage } from '~/utils/metrika-storage'

export default defineNuxtPlugin((nuxtApp) => {
  if (/^\/admin(?:\/|$)/.test(location.pathname)) return
  const { consent, ready, active, configured, counterId, track } = useAnalytics()
  let script: HTMLScriptElement | undefined
  let loaded = false
  let lastPath = ''
  function pageView() {
    if (/^\/admin(?:\/|$)/.test(location.pathname)) { disable(); return }
    if (!active.value || consent.value !== 'accepted') return
    const path = analyticsPage(location.pathname)
    if (!path) { disable(); return }
    if (path === lastPath) return
    window.ym?.(counterId, 'hit', path, { referer: lastPath || '/', title: 'Портфолио' })
    lastPath = path
    if (/^\/portfolio\/[^/]+$/.test(path)) track('portfolio_case_view')
  }
  function initialize() {
    if (!analyticsPage(location.pathname)) return
    if (!loaded || active.value || consent.value !== 'accepted') return
    window.ym?.(counterId, 'init', {
      defer: true, webvisor: false, clickmap: false, trackLinks: false,
      trackHash: false, accurateTrackBounce: false, ecommerce: false,
      childIframe: false, sendTitle: false, disableYtm: true,
      url: analyticsPage(location.pathname), referer: '/',
    })
    active.value = true
    pageView()
  }
  function enable() {
    if (!analyticsPage(location.pathname)) return
    if (!configured || consent.value !== 'accepted' || !ready.value) return
    if (loaded) { initialize(); return }
    if (script) return
    window.ym = Object.assign((...args: unknown[]) => { window.ym!.a!.push(args) }, { a: [] as unknown[][], l: Date.now() })
    script = document.createElement('script')
    script.src = 'https://mc.yandex.ru/metrika/tag.js'
    script.async = true
    script.referrerPolicy = 'no-referrer'
    // Do not queue init: a refusal while downloading must win.
    script.onload = () => { loaded = true; initialize() }
    script.onerror = () => { script?.remove(); script = undefined }
    document.head.append(script)
  }
  function disable() {
    const wasActive = active.value
    active.value = false
    lastPath = ''
    try {
      if (wasActive) window.ym?.(counterId, 'destruct')
    } finally { clearMetrikaStorage() }
  }
  watch(consent, value => {
    if (value === 'accepted') enable()
    else disable()
  }, { flush: 'sync' })
  nuxtApp.hook('app:mounted', () => {
    ready.value = true
    try { consent.value = readConsent(localStorage.getItem(CONSENT_KEY)) } catch { consent.value = 'unknown' }
    if (consent.value === 'accepted') enable()
    else clearMetrikaStorage()
    window.addEventListener('storage', event => {
      if (event.key === CONSENT_KEY || event.key === null) consent.value = readConsent(event.newValue)
    })
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-event]') : null
      if (target?.dataset.event && analyticsEvents.includes(target.dataset.event as AnalyticsEvent)) track(target.dataset.event as AnalyticsEvent)
    })
  })
  nuxtApp.hook('page:finish', pageView)
  nuxtApp.$router.beforeEach(to => {
    if (!analyticsPage(to.path)) { disable(); window.location.assign(to.fullPath); return false }
  })
})
