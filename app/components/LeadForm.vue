<script setup lang="ts">
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { Button } from '~/components/ui/button'
import { phoneMask as vPhoneMask } from '~/utils/phone-mask'
import { QUIZ_VERSION } from '#shared/schemas/leads'
import type { LeadField } from '#shared/utils/lead-errors'
import { leadTypes, projectTypeForService, projectCta } from '~/utils/lead-intent'
const route = useRoute()
const props = withDefaults(defineProps<{ idPrefix?: string; quizSummary?: string; quizAnswers?: string[]; projectType?: string; actionLabel?: string; showContactOptions?: boolean; heading?: string; description?: string; note?: string }>(), { idPrefix: 'lead', quizSummary: '', quizAnswers: () => [], projectType: '', actionLabel: '', showContactOptions: true, heading: '', description: '', note: '' })
function fieldId(name: string) { return `${props.idPrefix}-${name}` }
const { track } = useAnalytics()
const form = reactive({ name: '', contact: '', method: 'telegram', projectType: props.projectType || projectTypeForService(route.query.service), message: '', consent: false, website: '' })
const submitLabel = computed(() => props.actionLabel || projectCta(form.projectType))
const messagePlaceholder = computed(() => {
  if (form.projectType === projectTypeForService('frontend')) return 'Ссылка на макет, стек, объём работ и желаемые сроки…'
  if (form.projectType === projectTypeForService('websites')) return 'О бизнесе, услугах и задаче будущего сайта…'
  if (form.projectType === projectTypeForService('telegram')) return 'Что должен делать бот и чем нужно управлять в админ-панели…'
  if (form.projectType === projectTypeForService('automation')) return 'Какие сервисы используете и что хотите автоматизировать…'
  return 'О бизнесе, идее и том, что хочется получить…'
})
const submission = useLeadSubmission()
const { errors, pending, success, errorMessage: submitError, showAlternatives } = submission
const { data: consentDocument, refresh: refreshConsent } = useFetch('/api/v1/consent', { key: 'lead-consent' })
const successPanel = ref<HTMLElement>()
const feedback = ref<HTMLElement>()
const formElement = ref<HTMLFormElement>()
const documentLoading = ref(false)
const documentRetry = ref<HTMLButtonElement>()
watch(() => consentDocument.value?.version, (version, previous) => { if (version !== previous) form.consent = false })
const ready = ref(false)
onMounted(() => { ready.value = true })
const opened = ref(false)
watch(() => [props.projectType, route.query.service], () => { form.projectType = props.projectType || projectTypeForService(route.query.service) })
function onOpen() { if (!opened.value) { opened.value = true; track('lead_form_open') } }
function payload() {
  const formId = props.quizAnswers.length ? 'quiz-main' : route.path === '/contacts' ? 'contact-main' : route.path.startsWith('/services/') ? 'service-main' : route.path === '/for-agencies' ? 'agency-main' : 'contact-section'
  return { ...form, consent: { accepted: form.consent, version: consentDocument.value?.version || 'unavailable' }, formId, pagePath: route.path, quiz: props.quizAnswers.length ? { version: QUIZ_VERSION, answers: props.quizAnswers } : undefined }
}
watch(() => form.method, () => { form.contact = ''; submission.clearField('contact'); submission.clearField('method') })
for (const field of ['name', 'contact', 'projectType', 'message', 'consent'] as const) {
  watch(() => form[field], () => submission.revalidateField(field, payload()))
}
async function focusError() {
  await nextTick()
  const fields: LeadField[] = ['name', 'method', 'contact', 'projectType', 'message', 'consent']
  for (const field of fields) {
    if (!errors.value[field]) continue
    const element = document.getElementById(fieldId(field === 'projectType' ? 'type' : field))
    if (element && !element.matches(':disabled')) { element.focus(); return }
  }
  if (!consentDocument.value) documentRetry.value?.focus()
  else feedback.value?.focus()
}
async function reloadDocument() {
  if (documentLoading.value) return
  documentLoading.value = true
  try {
    await refreshConsent()
    if (!consentDocument.value) submission.documentUnavailable()
    else if (submission.failure.value?.code === 'CONSENT_DOCUMENT') submission.reset()
  } finally { documentLoading.value = false }
}
async function submit() {
  if (!ready.value || pending.value || documentLoading.value) return
  if (!consentDocument.value) { submission.documentUnavailable(); await focusError(); return }
  if (!submission.validate(payload()).success) { await focusError(); return }
  const sent = await submission.submit(payload())
  if (sent) {
    track('lead_submit_success')
    if (props.quizSummary) track('quiz_lead_submit_success')
    Object.assign(form, { name: '', contact: '', message: '', consent: false, website: '' })
    await nextTick(); successPanel.value?.focus()
  } else {
    if (['CONSENT_OUTDATED', 'CONSENT_NOT_CONFIGURED', 'TEST_DOCUMENT', 'IMMUTABLE_DOCUMENT'].includes(submission.errorCode.value)) { form.consent = false; await refreshConsent() }
    track('lead_submit_error')
    await focusError()
  }
}
async function returnToForm() {
  submission.reset()
  await nextTick()
  formElement.value?.querySelector<HTMLElement>('input:not(:disabled)')?.focus()
}

</script>
<template>
  <div class="lead-form-shell">
    <div v-if="success" ref="successPanel" class="form-success" role="status" tabindex="-1"><span class="success-symbol"><AppIcon name="success" :size="38" /></span><h3>Заявка отправлена</h3><p>Спасибо! Ваша заявка успешно отправлена. Я свяжусь с вами выбранным способом в ближайшее рабочее время.</p><button class="button button-light" @click="returnToForm">Вернуться к форме</button></div>
    <form v-else ref="formElement" class="lead-form ym-disable-keys" method="post" action="/api/v1/leads" novalidate :aria-busy="pending" @submit.prevent="submit" @focusin="onOpen">
      <header v-if="heading" class="lead-form-intro"><h3>{{ heading }}</h3><p v-if="description">{{ description }}</p></header>
      <noscript class="form-noscript">Для отправки формы включите JavaScript. Можно написать мне напрямую в Telegram или по электронной почте — ссылки находятся рядом с формой.</noscript>
      <fieldset class="lead-form-fields" :disabled="!ready || pending" :aria-label="heading || 'Заявка на обсуждение проекта'">
      <div class="form-row"><div class="form-field"><label :for="fieldId('name')">Как к вам обращаться <span class="optional">необязательно</span></label><Input :id="fieldId('name')" v-model="form.name" name="name" autocomplete="given-name" placeholder="Ваше имя" minlength="2" maxlength="80" :aria-invalid="!!errors.name" :aria-describedby="errors.name ? fieldId('error-name') : undefined" /><span v-if="errors.name" :id="fieldId('error-name')" class="field-error" role="alert">{{ errors.name }}</span></div><div class="form-field"><label :for="fieldId('method')">Где вам удобно общаться</label><div class="select-wrap"><select :id="fieldId('method')" v-model="form.method" name="method" :aria-invalid="!!errors.method" :aria-describedby="errors.method ? fieldId('error-method') : undefined"><option value="telegram">Telegram</option><option value="max">MAX</option><option value="phone">Телефон</option><option value="email">Email</option></select><AppIcon name="down" :size="17" /></div><span v-if="errors.method" :id="fieldId('error-method')" class="field-error" role="alert">{{ errors.method }}</span></div></div>
      <div class="form-field"><label :for="fieldId('contact')">{{ form.method === 'email' ? 'Электронная почта' : form.method === 'phone' ? 'Номер телефона' : form.method === 'max' ? 'Ваш контакт в MAX' : 'Ваш Telegram' }} <span>*</span></label><Input :id="fieldId('contact')" v-model="form.contact" v-phone-mask="form.method === 'phone'" name="contact" :type="form.method === 'email' ? 'email' : form.method === 'phone' ? 'tel' : 'text'" :autocomplete="form.method === 'email' ? 'email' : form.method === 'phone' ? 'tel' : 'off'" :placeholder="form.method === 'email' ? 'you@company.ru' : form.method === 'phone' ? '+7 (___) ___-__-__' : form.method === 'max' ? 'https://max.ru/u/…' : '@username'" required :maxlength="form.method === 'phone' ? 25 : 150" :inputmode="form.method === 'phone' ? 'tel' : form.method === 'email' ? 'email' : 'text'" :aria-invalid="!!errors.contact" :aria-describedby="errors.contact ? fieldId('error-contact') : undefined" /><span v-if="errors.contact" :id="fieldId('error-contact')" class="field-error" role="alert">{{ errors.contact }}</span></div>
      <div v-if="!quizSummary" class="form-field"><label :for="fieldId('type')">Направление проекта <span class="optional">необязательно</span></label><div class="select-wrap"><select :id="fieldId('type')" v-model="form.projectType" name="projectType" :aria-invalid="!!errors.projectType" :aria-describedby="errors.projectType ? fieldId('error-type') : undefined"><option value="">Выберите тип проекта</option><option v-for="type in leadTypes" :key="type">{{ type }}</option></select><AppIcon name="down" :size="17" /></div><span v-if="errors.projectType" :id="fieldId('error-type')" class="field-error" role="alert">{{ errors.projectType }}</span></div>
      <div v-if="!quizSummary" class="form-field"><label :for="fieldId('message')">Несколько слов о задаче <span class="optional">необязательно</span></label><Textarea :id="fieldId('message')" v-model="form.message" name="message" rows="3" maxlength="2000" :placeholder="messagePlaceholder" :aria-invalid="!!errors.message" :aria-describedby="errors.message ? fieldId('error-message') : undefined"></Textarea><span v-if="errors.message" :id="fieldId('error-message')" class="field-error" role="alert">{{ errors.message }}</span></div>
      <p class="form-note">Не указывайте пароли, паспортные, банковские данные и другие сведения, не нужные для обсуждения проекта.</p>
      <div class="honeypot" aria-hidden="true"><label :for="fieldId('website')">Не заполняйте это поле</label><input :id="fieldId('website')" v-model="form.website" name="website" tabindex="-1" autocomplete="off"></div>
      <div><label class="consent-label"><input :id="fieldId('consent')" v-model="form.consent" type="checkbox" name="consent" required :disabled="!consentDocument" :aria-invalid="!!errors.consent" :aria-describedby="errors.consent ? fieldId('error-consent') : undefined"><span>Даю <NuxtLink to="/consent" target="_blank">согласие на обработку персональных данных</NuxtLink> для рассмотрения моей заявки и связи со мной.</span></label><span v-if="errors.consent" :id="fieldId('error-consent')" class="field-error" role="alert">{{ errors.consent }}</span><p class="form-note"><NuxtLink to="/privacy" target="_blank">Политика обработки персональных данных</NuxtLink></p><div v-if="!consentDocument" class="form-note" role="status">Текст согласия пока недоступен. Загрузите его перед отправкой.<button ref="documentRetry" type="button" class="text-link" :disabled="documentLoading" @click="reloadDocument">{{ documentLoading ? 'Загружаю…' : 'Повторить загрузку документа' }}</button></div><details v-if="consentDocument" class="form-note"><summary>Текст согласия · {{ consentDocument.version }}</summary><p style="white-space: pre-line; text-align: left">{{ consentDocument.content }}</p></details></div>
      <p v-if="submitError" :id="fieldId('feedback')" ref="feedback" class="form-error" role="alert" tabindex="-1">{{ submitError }}</p>
      <Button class="button form-submit" type="submit" :disabled="pending"><span>{{ pending ? 'Отправляю…' : submitLabel }}</span><AppIcon v-if="!pending" name="arrowRight" :size="19" /></Button>
      <p class="form-note" :class="{ 'form-note-context': note }"><AppIcon v-if="note" name="shield" :size="17" /><span>{{ note || 'Расскажу о вариантах реализации и предварительно оценю работу.' }}</span></p>
      </fieldset>
      <ContactOptions v-if="showContactOptions || showAlternatives" :class="{ 'form-alternatives': showAlternatives }" :form-type="quizSummary ? 'quiz' : 'lead'" :location="quizSummary ? 'quiz-result' : 'lead-form'" />
    </form>
  </div>
</template>

<style scoped>
.lead-form-fields { display: grid; gap: 17px; min-width: 0; margin: 0; padding: 0; border: 0; }
.form-noscript { color: var(--ink); font-size: 14px; line-height: 1.7; }
.form-alternatives { margin-top: 22px; }
.form-direct { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; margin: 0; font-size: 14px; line-height: 1.7; }
.form-direct a { display: inline-flex; align-items: center; min-height: 44px; color: var(--blue); text-decoration: underline; text-underline-offset: 3px; }
.consent-label input[aria-invalid="true"]:not(:checked) {
  appearance: none;
  border: 1px solid #c53e4b;
  border-radius: 3px;
  background: #fff;
}
.consent-label input:focus-visible { outline: 2px solid var(--blue); outline-offset: 3px; }
@media (forced-colors: active) {
  .consent-label input[aria-invalid="true"]:not(:checked) { appearance: auto; }
}
.form-note { font-size: 14px; }
.form-note :deep(a), .consent-label :deep(a) { display: inline-block; min-height: 24px; padding-block: 3px; }
.form-note > summary { min-height: 32px; padding-block: 8px; cursor: pointer; }
.lead-form-intro { margin-bottom: 4px; }
.lead-form-intro h3 { margin: 0 0 8px; font-size: 22px; line-height: 1.4; letter-spacing: -.02em; }
.lead-form-intro p { margin: 0; font-size: 14px; line-height: 1.7; color: var(--muted); }
.form-note-context { display: flex; justify-content: center; align-items: flex-start; gap: 8px; line-height: 1.7; }
.form-note-context svg { flex-shrink: 0; margin-top: 3px; }
.form-row { grid-template-columns: 1fr; gap: 17px; }
.form-submit { position: relative; justify-content: center; padding-inline: 48px; text-align: center; }
.form-submit :deep(svg) { position: absolute; right: 18px; top: 50%; transform: translateY(-50%); }
.form-field :is(input, select, textarea) {
  transition: border-color .2s, background-color .2s, box-shadow .2s;
}
.form-field :is(input, select, textarea):focus {
  outline: none;
  border-color: #b0badd;
  background-color: #fff;
  box-shadow: 0 0 16px #445df51f, 0 4px 12px #1d2b6310;
}
.form-field :is(input, select, textarea)[aria-invalid="true"]:focus {
  border-color: #c53e4b;
  box-shadow: 0 0 16px #c53e4b1a, 0 4px 12px #1d2b6310;
}
@media (prefers-reduced-motion: reduce) {
  .form-field :is(input, select, textarea) { transition: none; }
}
@media (forced-colors: active) {
  .form-field :is(input, select, textarea):focus { outline: 2px solid Highlight; outline-offset: 2px; }
}
</style>
