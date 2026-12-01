<script setup lang="ts">
import { getQuizQuestions, getQuizRecommendation, selectQuizAnswer, formatQuizPlan, formatQuizSummary } from '~/data/quiz'
import { projects } from '~/data/projects'

const { track } = useAnalytics()
const dialog = ref<HTMLDialogElement>()
const heading = ref<HTMLElement>()
const scrollArea = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const step = ref(0)
const answers = ref<string[]>([])
const contactOpen = ref(false)
const started = ref(false)
const completedTracked = ref(false)
const questions = computed(() => getQuizQuestions(answers.value))
const totalSteps = 5
const progressPercent = computed(() => Math.round(Math.min(step.value + 1, totalSteps) / totalSteps * 100))
const completed = computed(() => questions.value.length > 1 && step.value === questions.value.length)
const question = computed(() => questions.value[Math.min(step.value, questions.value.length - 1)]!)
const recommendation = computed(() => getQuizRecommendation(answers.value))
const example = computed(() => projects.find(project => project.slug === recommendation.value.projectSlug))
const summary = computed(() => formatQuizSummary(answers.value))
const plan = computed(() => formatQuizPlan(answers.value))
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
const manualPlan = ref<HTMLTextAreaElement>()
let previousOverflow: string | undefined

function open() {
  dialog.value?.showModal()
  previousOverflow = document.documentElement.style.overflow
  document.documentElement.style.overflow = 'hidden'
  if (!started.value) { track('quiz_start'); started.value = true }
  focusHeading()
}
function restoreScroll() {
  if (previousOverflow !== undefined) document.documentElement.style.overflow = previousOverflow
  previousOverflow = undefined
}
function onClose() {
  restoreScroll()
  trigger.value?.focus({ preventScroll: true })
}
async function focusHeading() {
  await nextTick()
  scrollArea.value?.scrollTo({ top: 0 })
  heading.value?.focus({ preventScroll: true })
}
function next() {
  if (!question.value.options.includes(answers.value[step.value] || '')) return
  track('quiz_step_complete')
  step.value++
  if (completed.value && !completedTracked.value) { track('quiz_complete'); completedTracked.value = true }
  focusHeading()
}
function selectAnswer(value: string) {
  answers.value = selectQuizAnswer(answers.value, step.value, value)
  copyState.value = 'idle'
}
async function copyPlan() {
  try {
    await navigator.clipboard.writeText(plan.value)
    copyState.value = 'copied'
  } catch {
    copyState.value = 'manual'
    await nextTick()
    manualPlan.value?.focus()
    manualPlan.value?.select()
  }
}
function back() {
  contactOpen.value = false
  step.value = Math.max(0, step.value - 1)
  focusHeading()
}
function showContact() {
  contactOpen.value = true
  track('quiz_contact_click')
  nextTick(() => dialog.value?.querySelector<HTMLElement>('#quiz-name')?.focus())
}
function trapFocus(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !dialog.value) return
  const elements = Array.from(dialog.value.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not([tabindex="-1"]), select, textarea')).filter(el => el.getClientRects().length)
  const first = elements[0]
  const last = elements[elements.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
onBeforeUnmount(restoreScroll)
</script>

<template>
  <section id="quiz" class="quiz-section" aria-labelledby="quiz-banner-title">
    <div class="container">
      <div class="quiz-banner">
        <div class="quiz-banner-copy">
          <span class="eyebrow">От вашей задачи — к решению</span>
          <h2 id="quiz-banner-title">С чего начать<br>ваш проект?</h2>
          <p>Ответьте на несколько вопросов — получите подходящий вариант, состав первого этапа и список материалов для старта.</p>
        </div>
        <div class="quiz-banner-action">
          <span class="quiz-banner-icon"><AppIcon name="layers" :size="30" /></span>
          <p>Понятный план.<br>Что подготовить и что отложить.</p>
          <button ref="trigger" class="button" aria-haspopup="dialog" @click="open">Разобраться с задачей</button>
          <span class="quiz-banner-note">5 вопросов · результат без контактов</span>
        </div>
      </div>
    </div>
    <dialog ref="dialog" class="quiz-dialog" aria-labelledby="quiz-heading" @close="onClose" @keydown="trapFocus" @click="(event: MouseEvent) => { if (event.target === dialog) dialog?.close() }">
      <div class="quiz-dialog-top">
          <span class="eyebrow">План вашего проекта</span>
          <button class="icon-button quiz-close" type="button" aria-label="Закрыть квиз" @click="dialog?.close()"><AppIcon name="close" /></button>
        </div>
      <div ref="scrollArea" class="quiz-dialog-inner">
        <template v-if="!completed">
          <div class="quiz-progress-meta"><p class="quiz-step">Вопрос {{ step + 1 }} из {{ totalSteps }}</p><span class="quiz-progress-percent" aria-hidden="true">{{ progressPercent }}%</span></div>
          <div class="quiz-progress" role="progressbar" aria-label="Этап квиза" :aria-valuenow="progressPercent" :aria-valuemin="0" :aria-valuemax="100" :aria-valuetext="`Вопрос ${step + 1} из ${totalSteps}`"><span :style="{ width: `${progressPercent}%` }"></span></div>
          <h2 id="quiz-heading" ref="heading" tabindex="-1">{{ question.title }}</h2>
          <p class="quiz-hint">{{ question.hint }}</p>
          <fieldset class="quiz-options">
            <legend class="quiz-sr-only">{{ question.title }}</legend>
            <label v-for="option in question.options" :key="`${step}-${option}`" class="quiz-option" :class="{ selected: answers[step] === option }">
              <input type="radio" :name="`quiz-step-${step}`" :value="option" :checked="answers[step] === option" @change="selectAnswer(option)">
              <span>{{ option }}</span><span class="quiz-radio" aria-hidden="true"><AppIcon v-if="answers[step] === option" name="check" :size="14" /></span>
            </label>
          </fieldset>
          <div class="quiz-navigation">
            <button v-if="step > 0" type="button" class="quiz-back" @click="back">Назад</button>
            <span v-else class="quiz-navigation-note">Выберите один вариант</span>
            <button type="button" class="button quiz-next" :disabled="!answers[step]" @click="next">{{ step === questions.length - 1 && step > 0 ? 'Получить план' : 'Продолжить' }}</button>
          </div>
        </template>
        <div v-else class="quiz-result">
          <span class="quiz-result-label"><AppIcon name="success" :size="19" /> Ваш предварительный план</span>
          <h2 id="quiz-heading" ref="heading" tabindex="-1">{{ recommendation.title }}</h2>
          <p class="quiz-hint">{{ recommendation.description }}</p>
          <details class="quiz-answers">
            <summary>Ваша задача: {{ answers[0] }}</summary>
            <dl><div v-for="(item, index) in questions.slice(1)" :key="item.title"><dt>{{ item.title }}</dt><dd>{{ answers[index + 1] }}</dd></div></dl>
          </details>
          <div class="quiz-result-details">
            <div><h3>Что входит в первый этап</h3><ul><li v-for="item in recommendation.includes" :key="item"><AppIcon name="check" :size="17" /><span>{{ item }}</span></li></ul></div>
            <div><h3>План действий</h3><ol><li v-for="item in recommendation.steps" :key="item">{{ item }}</li></ol></div>
            <div><h3>Что подготовить</h3><ul><li v-for="item in recommendation.preparation" :key="item"><AppIcon name="check" :size="17" /><span>{{ item }}</span></li></ul></div>
            <div><h3>Что можно отложить</h3><ul><li v-for="item in recommendation.defer" :key="item"><AppIcon name="check" :size="17" /><span>{{ item }}</span></li></ul></div>
          </div>
          <NuxtLink v-if="example" :prefetch="false" :to="`/portfolio/${example.slug}`" class="quiz-example" @click="dialog?.close()">
            <img :src="example.image" :alt="`Пример работы: ${example.title}`" width="1440" height="1000" loading="lazy">
            <span><small>Пример в портфолио</small><strong>{{ example.title }}</strong><span>{{ recommendation.projectNote }}</span><span class="text-blue">Посмотреть проект</span></span>
          </NuxtLink>
          <div class="quiz-plan-tools">
            <button class="button button-outline" type="button" @click="copyPlan">{{ copyState === 'copied' ? 'План скопирован' : 'Скопировать план' }}</button>
            <button class="quiz-back" type="button" @click="back">Изменить ответы</button>
          </div>
          <p class="quiz-copy-status" role="status">{{ copyState === 'copied' ? 'План с ответами скопирован. Его можно сохранить или переслать.' : copyState === 'manual' ? 'Не удалось скопировать автоматически. Выделите и скопируйте текст ниже.' : '' }}</p>
          <div v-if="copyState === 'manual'" class="quiz-manual-copy"><label for="quiz-plan">Ваш план для копирования</label><textarea id="quiz-plan" ref="manualPlan" :value="plan" readonly rows="8" @focus="manualPlan?.select()"></textarea></div>
          <div class="quiz-next-step"><h3>Следующий шаг</h3><p>{{ recommendation.nextStep }}</p><button v-if="!contactOpen" class="button" type="button" @click="showContact">{{ recommendation.cta }}</button></div>
          <div v-if="contactOpen" class="quiz-contact">
            <h3>{{ recommendation.cta }}</h3>
            <p>Оставьте контакт для ответа. Ваши ответы и рекомендация приложатся к заявке.</p>
            <LeadForm id-prefix="quiz" :quiz-summary="summary" :quiz-answers="answers" :project-type="recommendation.projectType" :action-label="recommendation.cta" />
          </div>
        </div>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.quiz-section { padding: 0 0 100px; }
.quiz-banner { display: grid; grid-template-columns: 1.3fr 1fr; gap: 60px; padding: 48px 52px; border: 1px solid #dfe5fc; border-radius: 22px; background: linear-gradient(115deg, #eef1ff, #f5f7ff); }
.quiz-banner h2 { margin: 18px 0; font-size: clamp(30px, 3vw, 42px); line-height: 1.17; }
.quiz-banner-copy > p { max-width: 470px; color: var(--muted); line-height: 1.8; }
.quiz-banner-action { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; padding-left: 38px; border-left: 1px solid #d7def8; }
.quiz-banner-icon { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 14px; background: white; color: var(--blue); box-shadow: 0 5px 20px #344bab0a; }
.quiz-banner-action > p { margin: 16px 0 20px; font-size: 18px; line-height: 1.6; }
.quiz-banner-note { margin-top: 13px; color: var(--muted); font-size: 14px; }
.quiz-dialog { width: min(760px, calc(100% - 40px)); max-height: calc(100dvh - 64px); margin: auto; padding: 0; border: 1px solid #e0e5f1; border-radius: 20px; background: #fff; color: var(--ink); box-shadow: 0 30px 100px #0a143a40; overflow: hidden; }
.quiz-dialog-inner::-webkit-scrollbar { width: 8px; }
.quiz-dialog-inner::-webkit-scrollbar-track { background: #f5f7fc; border-radius: 20px; }
.quiz-dialog-inner::-webkit-scrollbar-thumb { background: #a5b0d2; border: 2px solid #f5f7fc; border-radius: 20px; }
.quiz-dialog-inner::-webkit-scrollbar-thumb:hover { background: #7e90c5; }
.quiz-dialog-inner::-webkit-scrollbar-button { display: none; }
.quiz-dialog::backdrop { background: #111b42a6; backdrop-filter: blur(5px); }
.quiz-dialog[open] { display: flex; flex-direction: column; }
.quiz-dialog-inner { min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #a5b0d2 #f5f7fc; margin: 0 6px 18px 0; padding: 0 32px 18px 38px; }
.quiz-dialog-top { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 15px; margin-bottom: 24px; padding: 28px 38px 8px; background: white; }
.quiz-close { flex-shrink: 0; border-radius: 50%; background: #f2f4fb; }
.quiz-progress-meta { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 10px; }
.quiz-progress-percent { color: var(--blue); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
.quiz-progress { height: 6px; overflow: hidden; border-radius: 99px; background: #e9edf7; margin-bottom: 24px; }
.quiz-progress span { display: block; height: 100%; border-radius: inherit; background: var(--blue); transition: width .2s ease; }
.quiz-step, .quiz-result-label { font-size: 14px; color: var(--blue); }
.quiz-step { margin: 0; }
.quiz-dialog h2 { margin: 0; font-size: clamp(26px, 3vw, 34px); line-height: 1.25; letter-spacing: -.04em; }
.quiz-dialog h2:focus { outline: none; }
.quiz-hint { margin: 16px 0 24px; color: var(--muted); font-size: 16px; line-height: 1.7; }
.quiz-options { display: grid; gap: 10px; margin: 0; padding: 0; border: 0; min-width: 0; }
.quiz-option { position: relative; display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 58px; padding: 14px 18px; border: 1px solid #e0e5f0; border-radius: 10px; background: #fafbfe; cursor: pointer; font-size: 16px; line-height: 1.5; transition: background .2s, border-color .2s, box-shadow .2s; }
.quiz-option:hover { border-color: #b0badd; background: #f4f6ff; }
.quiz-option.selected { background: #eef1ff; border-color: #a5b0fa; }
.quiz-option:has(input:focus-visible) { border-color: #7e90ea; box-shadow: 0 0 16px #445df52b; }
.quiz-option input, .quiz-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.quiz-radio { display: grid; place-items: center; width: 22px; height: 22px; flex-shrink: 0; border: 1px solid #c4cce1; border-radius: 50%; background: white; }
.selected .quiz-radio { border-color: var(--blue); background: var(--blue); color: white; }
.quiz-navigation { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-top: 28px; }
.quiz-back { min-height: 44px; padding: 8px 0; border: 0; background: transparent; color: var(--muted); text-decoration: underline; text-underline-offset: 4px; cursor: pointer; font: inherit; font-size: 14px; }
.quiz-back:hover { color: var(--blue); }
.quiz-navigation-note { color: var(--muted); font-size: 14px; }
.quiz-next:disabled { background: #e6eaf4; color: #59677f; box-shadow: none; cursor: default; }
.quiz-result-label { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
.quiz-result-details { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; padding: 24px; background: #f5f7fc; border-radius: 12px; }
.quiz-dialog h3 { margin: 0 0 12px; font-size: 17px; line-height: 1.5; }
.quiz-result-details ul { display: grid; gap: 12px; padding: 0; margin: 0; list-style: none; }
.quiz-result-details li { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; line-height: 1.7; }
.quiz-result-details li svg { margin-top: 3px; color: var(--blue); flex-shrink: 0; }
.quiz-result-details ol { display: grid; gap: 12px; margin: 0; padding-left: 20px; }
.quiz-result-details ol li { display: list-item; padding-left: 4px; }
.quiz-result-details ol li::marker { color: var(--blue); }
.quiz-answers { margin: 0 0 24px; border-block: 1px solid #e5e9f2; font-size: 14px; line-height: 1.7; }
.quiz-answers summary { padding-block: 14px; cursor: pointer; font-weight: 600; }
.quiz-answers dl { display: grid; gap: 12px; margin: 0 0 16px; }
.quiz-answers dt { color: var(--muted); }
.quiz-answers dd { margin: 2px 0 0; }
.quiz-plan-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; margin-top: 24px; }
.quiz-copy-status { margin: 10px 0 0; color: var(--muted); font-size: 14px; line-height: 1.6; }
.quiz-copy-status:empty { margin: 0; }
.quiz-next-step { margin-top: 28px; padding-top: 24px; border-top: 1px solid #e5e9f2; }
.quiz-next-step p { margin: 0 0 20px; color: var(--muted); line-height: 1.7; }
.quiz-next-step .button { max-width: 100%; white-space: normal; text-align: center; }
.quiz-manual-copy { display: grid; gap: 8px; margin-top: 16px; font-size: 14px; }
.quiz-manual-copy textarea { width: 100%; padding: 12px; border: 1px solid #c4cce1; border-radius: 8px; color: var(--ink); background: white; font: inherit; line-height: 1.6; resize: vertical; }
.quiz-result-details p { color: var(--muted); font-size: 14px; line-height: 1.7; margin: 0; }
.quiz-result-details .quiz-timing { margin-top: 14px; }
.quiz-example { display: grid; grid-template-columns: 128px 1fr; align-items: center; gap: 20px; padding: 20px 0; margin-top: 6px; text-decoration: none; border-bottom: 1px solid #e5e9f2; }
.quiz-example img { width: 128px; height: 100px; object-fit: cover; object-position: top; border: 1px solid #e5e9f2; border-radius: 8px; }
.quiz-example > span { display: grid; gap: 5px; }
.quiz-example small, .quiz-example span span { font-size: 14px; line-height: 1.5; color: var(--muted); }
.quiz-example strong { font-size: 18px; }
.quiz-example span .text-blue { color: var(--blue); }
.quiz-result-actions { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-top: 24px; }
.quiz-contact { border-top: 1px solid #e5e9f2; padding-top: 26px; margin-top: 22px; }
.quiz-contact > p { color: var(--muted); font-size: 14px; line-height: 1.7; margin: 0 0 22px; }
.quiz-contact :deep(.lead-form-shell) { padding: 0; border-radius: 0; box-shadow: none; }
@media (max-width: 959px) {
  .quiz-section { padding-bottom: 70px; }
  .quiz-banner { gap: 28px; padding: 34px; }
  .quiz-banner-action { padding-left: 28px; }
}
@media (max-width: 767px) {
  .quiz-section { padding-bottom: 55px; }
  .quiz-banner { grid-template-columns: 1fr; gap: 26px; padding: 28px 24px; }
  .quiz-banner-action { border-left: 0; border-top: 1px solid #d7def8; padding: 24px 0 0; }
  .quiz-banner-icon, .quiz-banner-action > p { display: none; }
  .quiz-banner-action .button { width: 100%; }
  .quiz-dialog { width: 100%; max-width: none; height: 100dvh; max-height: 100dvh; border: 0; border-radius: 0; }
  .quiz-dialog-inner { margin: 0; padding: 0 20px max(28px, env(safe-area-inset-bottom)); }
  .quiz-dialog-top { padding: 20px 20px 8px; margin-bottom: 24px; }
  .quiz-result-details { grid-template-columns: 1fr; gap: 22px; padding: 20px; }
  .quiz-plan-tools { align-items: stretch; flex-direction: column; gap: 8px; }
  .quiz-next-step .button { width: 100%; }
  .quiz-example { grid-template-columns: 84px 1fr; gap: 14px; }
  .quiz-example img { width: 84px; height: 92px; }
  .quiz-navigation { gap: 10px; }
  .quiz-navigation-note { max-width: 90px; font-size: 13px; }
  .quiz-next { padding-inline: 18px; font-size: 14px; }
}
@media (prefers-reduced-motion: reduce) { .quiz-option, .quiz-progress span { transition: none; } }
@media (forced-colors: active) { .quiz-option:has(input:focus-visible) { outline: 2px solid Highlight; } .selected .quiz-radio { outline: 2px solid Highlight; } }
</style>
