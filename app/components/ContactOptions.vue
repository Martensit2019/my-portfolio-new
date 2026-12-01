<script setup lang="ts">
import { site, type TelegramSource } from '~/data/site'
import { availableContacts } from '#shared/utils/contact-links'
const props = withDefaults(defineProps<{ location?: string; formType?: 'lead' | 'quiz'; variant?: 'inline' | 'standalone'; theme?: 'light' | 'dark'; telegramSource?: TelegramSource }>(), { location: 'form', formType: 'lead', variant: 'standalone', theme: 'light', telegramSource: 'contacts' })
const links = availableContacts(site)
const { track } = useAnalytics()
const route = useRoute()
const previewBot = import.meta.dev && route.query.previewContactBot === '1'
function clicked(method: 'telegram_personal' | 'telegram_bot' | 'max_personal' | 'email') {
  track(`contact_${method}_click`, { page: route.path, formType: props.formType, source: props.formType, location: props.location, method })
}
</script>
<template>
  <section class="contact-options" :class="[`contact-options--${variant}`, `contact-options--${theme}`]" :aria-label="variant === 'inline' ? 'Удобнее без формы?' : 'Выберите удобный способ связи'">
    <h3>{{ variant === 'inline' ? 'Удобнее без формы?' : 'Выберите удобный способ связи' }}</h3>
    <p v-if="variant === 'inline'" class="contact-options-intro">Напишите мне напрямую.</p>
    <a v-if="links.bot" :href="links.bot" class="contact-option contact-bot" target="_blank" rel="noopener noreferrer" @click="clicked('telegram_bot')"><img src="/telegram.svg" width="24" height="24" alt="" aria-hidden="true"><span>Оставить заявку в Telegram<small>Помощник уточнит детали вашего проекта</small></span></a>
    <button v-if="previewBot && !links.bot" type="button" class="contact-option contact-bot" disabled><img src="/telegram.svg" width="24" height="24" alt="" aria-hidden="true"><span>Оставить заявку в Telegram<small>Помощник уточнит детали вашего проекта</small><small>Локальный предпросмотр — бот не подключён</small></span></button>
    <h4 v-if="variant === 'standalone'">Написать Андрею напрямую</h4>
    <div class="contact-options-personal">
      <TelegramLink :source="formType === 'quiz' ? 'quiz' : telegramSource" class="contact-option"><img src="/telegram.svg" width="24" height="24" alt="" aria-hidden="true">Telegram</TelegramLink>
      <a v-if="links.max" :href="links.max" class="contact-option" target="_blank" rel="noopener noreferrer" @click="clicked('max_personal')"><img src="/max.svg" width="24" height="24" alt="" aria-hidden="true">MAX</a>
    </div>
    <p v-if="variant === 'standalone'">Личное общение с разработчиком</p>
    <a :href="`mailto:${site.email}`" class="contact-options-email" @click="clicked('email')"><AppIcon name="mail" :size="18" /><span>{{ variant === 'inline' ? site.email : 'Или связаться по электронной почте' }}</span></a>
  </section>
</template>
<style scoped>
.contact-options { border-top: 1px solid #dce1ea; padding-top: 22px; margin-top: 3px; min-width: 0; text-align: center; }
.contact-options h3 { font-size: 16px; line-height: 1.5; margin: 0 0 18px; }
.contact-options h4 { font-size: 14px; font-weight: 600; margin: 0 0 12px; }
.contact-options-personal { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(120px, 100%), 1fr)); gap: 10px; }
.contact-option { display: flex; align-items: center; justify-content: center; gap: 9px; min-height: 48px; border: 1px solid #dce1ea; border-radius: 7px; padding: 10px 12px; background: #fafbfe; color: var(--ink); font-size: 14px; font-weight: 600; }
.contact-option img { flex-shrink: 0; }
.contact-option:hover { border-color: var(--blue); background: #f0f3ff; }
.contact-option:active { background: #e6ebff; }
.contact-options a:focus-visible { outline: 2px solid var(--blue); outline-offset: 4px; }
.contact-options p, .contact-option small { font-size: 13px; line-height: 1.6; color: var(--muted); font-weight: 400; }
.contact-options p { margin: 10px 0 8px; }
.contact-bot { margin-bottom: 18px; width: 100%; }
button.contact-bot:disabled { cursor: default; font-family: inherit; }
.contact-option small { display: block; margin-top: 3px; }
.contact-options-email { display: inline-flex; justify-content: center; align-items: center; gap: 8px; min-height: 44px; font-size: 13px; line-height: 1.6; color: var(--blue); }
.contact-options-email svg { flex-shrink: 0; }
.contact-options-email:hover span { text-decoration: underline; text-underline-offset: 3px; }
.contact-options--inline { border: 0; padding: 0; margin-top: 30px; text-align: left; }
.contact-options--inline h3 { margin-bottom: 8px; }
.contact-options--inline .contact-options-intro { margin: 0 0 16px; font-size: 14px; }
.contact-options--inline .contact-options-personal { display: flex; flex-wrap: wrap; gap: 10px; }
.contact-options--inline .contact-options-personal .contact-option { flex: 0 1 auto; min-width: 136px; padding-inline: 20px; }
.contact-options--inline .contact-options-email { margin-top: 10px; font-size: 15px; gap: 10px; overflow-wrap: anywhere; }
@media (max-width: 359px) { .contact-options--inline .contact-options-personal { flex-direction: column; align-items: flex-start; } }
.contact-options--dark { color: white; }
.contact-options--dark .contact-options-intro, .contact-options--dark .contact-option small { color: #c5cbe0; }
.contact-options--dark .contact-option { background: transparent; border-color: #64709c; color: white; }
.contact-options--dark .contact-option:hover { background: #ffffff12; border-color: #afbeff; }
.contact-options--dark .contact-option:active { background: #ffffff20; }
.contact-options--dark .contact-options-email { color: #dce3ff; }
.contact-options--dark a:focus-visible { outline-color: #afbeff; }
@media (max-width: 359px) { .contact-options-personal { grid-template-columns: 1fr; } }
</style>
