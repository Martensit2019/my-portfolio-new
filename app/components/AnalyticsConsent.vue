<script setup lang="ts">
const { consent, ready, settingsOpen, configured, setConsent } = useAnalytics()
// Preview the complete consent UI locally without configuring a real counter.
const showAnalyticsChoice = configured
const panel = ref<HTMLElement>()
const panelHeight = ref(0)
let observer: ResizeObserver | undefined
watch(panel, element => {
  observer?.disconnect()
  panelHeight.value = 0
  if (!element) return
  observer = new ResizeObserver(() => { panelHeight.value = element.getBoundingClientRect().height + 40 })
  observer.observe(element)
}, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
let opener: HTMLElement | null = null
watch(settingsOpen, async open => {
  if (open) {
    opener = document.activeElement as HTMLElement | null
    await nextTick()
    panel.value?.focus()
  } else opener?.focus({ preventScroll: true })
})
</script>
<template>
  <ClientOnly>
    <div aria-hidden="true" :style="{ height: `${panelHeight}px` }"></div>
    <aside v-if="ready && (settingsOpen || (showAnalyticsChoice && consent === 'unknown'))" ref="panel" class="cookie-notice" tabindex="-1" aria-labelledby="cookie-heading" @keydown.esc="settingsOpen = false">
      <strong id="cookie-heading">Настройки cookie</strong>
      <template v-if="showAnalyticsChoice">
        <p>Мы используем необходимые технологии для работы сайта и, с вашего разрешения, Яндекс Метрику для анализа посещаемости. Вы можете принять или отклонить аналитику. Подробнее — в <NuxtLink to="/privacy#analytics">Политике обработки персональных данных</NuxtLink>.</p>
        <div class="cookie-actions">
          <button type="button" class="button button-small" @click="setConsent('accepted')">Принять все</button>
          <button type="button" class="button button-small" @click="setConsent('rejected')">Только необходимые</button>
        </div>
      </template>
      <template v-else>
        <p>Яндекс Метрика сейчас отключена: аналитика не включена или счётчик не настроен. Используются технологии работы сайта и сохранения настроек. <NuxtLink to="/privacy#analytics">Подробнее</NuxtLink></p>
        <button type="button" class="button button-small cookie-close" @click="setConsent('rejected')">Только необходимые</button>
      </template>
      <button v-if="settingsOpen" type="button" class="plain-button cookie-close" @click="settingsOpen = false">Закрыть настройки</button>
    </aside>
  </ClientOnly>
</template>
<style scoped>
.cookie-notice { position: fixed; inset: auto 20px max(20px, env(safe-area-inset-bottom)) auto; width: min(520px, calc(100% - 40px)); max-width: none; max-height: calc(100dvh - 110px); overflow-y: auto; border-radius: 16px; box-shadow: 0 12px 48px #17202c24; padding: 24px; background: var(--surface); color: var(--ink); z-index: 50; }
.cookie-notice p { line-height: 1.65; }
.cookie-actions { flex-wrap: wrap; }
.cookie-actions .button { min-height: 44px; flex: 1 1 180px; }
.cookie-close { margin-top: 14px; min-height: 44px; }
.cookie-close + .cookie-close { margin-inline-start: 12px; }
.cookie-notice:focus-visible, a:focus-visible { outline: 3px solid var(--blue); outline-offset: 3px; }
@media (max-width: 480px) {
  .cookie-notice { inset: auto 12px max(12px, env(safe-area-inset-bottom)) 12px; width: auto; padding: 20px; border-radius: 14px; }
  .cookie-actions .button { flex: 1 1 100%; }
  .cookie-close { display: block; }
  .cookie-close + .cookie-close { margin-inline-start: 0; }
}
</style>
