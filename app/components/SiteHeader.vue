<script setup lang="ts">
import { useMediaQuery, useScrollLock } from '@vueuse/core'
import { contactLink, projectCta, projectTypeForService } from '~/utils/lead-intent'
const dialog = ref<HTMLDialogElement>()
const scrollLocked = useScrollLock(import.meta.client ? document.documentElement : null)
const desktop = useMediaQuery('(min-width: 1200px)')
const route = useRoute()
const headerIntent = computed(() => route.path === '/for-agencies' || route.query.service === 'frontend' ? 'frontend' : route.path === '/services/automation' || route.query.service === 'telegram' ? 'telegram' : route.query.service === 'automation' ? 'automation' : 'websites')
const headerCta = computed(() => projectCta(projectTypeForService(headerIntent.value)))
function openMenu() {
  if (!dialog.value || dialog.value.open) return
  dialog.value.showModal()
  scrollLocked.value = true
}
function closeMenu() {
  dialog.value?.close()
  scrollLocked.value = false
}
function onMenuClose() {
  if (!dialog.value?.open) scrollLocked.value = false
}
watch(() => route.fullPath, closeMenu)
watch(desktop, value => { if (value) closeMenu() })
onBeforeUnmount(closeMenu)
function trapFocus(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !dialog.value) return
  const elements = Array.from(dialog.value.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex="0"]'))
  const first = elements[0]
  const last = elements[elements.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
const links = [{ label: 'Сайты под ключ', href: '/services/websites' }, { label: 'Для студий', href: '/for-agencies' }, { label: 'Telegram-боты', href: '/services/automation' }, { label: 'Проекты', href: '/portfolio' }, { label: 'Обо мне', href: '/#about' }, { label: 'Контакты', href: '/contacts' }]
</script>
<template>
  <header class="site-header">
    <div class="container header-inner">
      <NuxtLink :prefetch="false" to="/" class="brand" aria-label="Андрей Спичак Веб-разработчик — на главную"><BrandLogo responsive /></NuxtLink>
      <nav class="desktop-nav" aria-label="Основная навигация"><NuxtLink v-for="link in links" :key="link.href" :prefetch="false" :to="link.href" :data-event="link.href === '/services/websites' ? 'service_websites_click' : link.href === '/for-agencies' ? 'service_frontend_click' : link.href === '/services/automation' ? 'service_telegram_click' : undefined">{{ link.label }}</NuxtLink></nav>
      <div class="header-actions">
        <NuxtLink :prefetch="false" :to="contactLink(headerIntent)" class="button button-small header-cta">{{ headerCta }}</NuxtLink>
        <ThemeToggle />
        <button class="icon-button mobile-menu-button" aria-label="Открыть меню" aria-haspopup="dialog" @click="openMenu"><AppIcon name="menu" /></button>
      </div>
    </div>
    <SiteBreadcrumbs />
    <dialog ref="dialog" class="mobile-dialog" aria-labelledby="menu-title" @keydown="trapFocus" @close="onMenuClose" @click="(event: MouseEvent) => { if (event.target === dialog) closeMenu() }">
      <div class="mobile-dialog-top"><span id="menu-title">Навигация</span><button class="icon-button" aria-label="Закрыть меню" @click="closeMenu"><AppIcon name="close" /></button></div>
      <nav aria-label="Мобильная навигация"><NuxtLink v-for="link in links" :key="link.href" :prefetch="false" :to="link.href" :data-event="link.href === '/services/websites' ? 'service_websites_click' : link.href === '/for-agencies' ? 'service_frontend_click' : link.href === '/services/automation' ? 'service_telegram_click' : undefined" @click="closeMenu">{{ link.label }}</NuxtLink></nav>
      <NuxtLink :prefetch="false" class="button" :to="contactLink(headerIntent)" @click="closeMenu">{{ headerCta }}</NuxtLink>
    </dialog>
  </header>
</template>

<style scoped>
.site-header { position: sticky; top: 0; }
.mobile-dialog { overscroll-behavior: contain; }
.site-header:has(.breadcrumb-bar) { border-bottom: 0; }
.desktop-nav { gap: 18px; font-size: 14px; }
@media (hover: hover) and (pointer: fine) {
  .desktop-nav a { position: relative; transition: color .2s ease; }
  .desktop-nav a::after { content: ''; position: absolute; left: 0; right: 0; top: calc(100% - 5px); height: 2px; border-radius: 2px; background: currentColor; transform: scaleX(0); transform-origin: center; transition: transform .22s ease; pointer-events: none; }
  .desktop-nav a:hover, .desktop-nav a:focus-visible { color: var(--blue); }
  .desktop-nav a:hover::after, .desktop-nav a:focus-visible::after { transform: scaleX(1); }
}
@media (prefers-reduced-motion: reduce) { .desktop-nav a, .desktop-nav a::after { transition: none; } }
@media (max-width: 1199px) { .desktop-nav { display: none; } .mobile-menu-button { display: grid; } .header-cta { margin-left: auto; } }
@media (max-width: 767px) { .mobile-dialog nav a { padding: 13px 0; font-size: 22px; } }
</style>
