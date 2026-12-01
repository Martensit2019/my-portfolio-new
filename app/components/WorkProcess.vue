<script setup lang="ts">
import { processSteps, type WorkStep } from '~/data/site'
withDefaults(defineProps<{ steps?: readonly WorkStep[] }>(), { steps: () => processSteps })
const labels = ['Задача', 'Структура', 'Условия', 'Разработка', 'Запуск']
</script>

<template>
  <ol class="work-journey" aria-label="Пять этапов работы над проектом">
    <li v-for="(step, index) in steps" :key="step.title" class="journey-step">
      <div class="journey-card">
        <span class="journey-label">{{ String(index + 1).padStart(2, '0') }} / {{ step.label || labels[index] }}</span>
        <AppIcon :name="step.icon" :size="26" class="journey-icon" />
        <h3>{{ step.title }}</h3>
        <p>{{ step.result }}</p>
      </div>
      <svg v-if="index < steps.length - 1" class="journey-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </li>
  </ol>
</template>

<style scoped>
:global(.process-section) { background: #fff; }
.work-journey {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 36px;
  margin: 38px 0 0;
  padding: 0;
  list-style: none;
}
.journey-step {
  position: relative;
  display: flex;
  min-width: 0;
}
.journey-card {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 280px;
  padding: 26px 20px 24px;
  border: 1px solid #e1e6ef;
  border-radius: 16px;
  background: #f5f7fb;
}
.journey-label {
  display: block;
  margin-bottom: 22px;
  color: #344054;
  font-size: 14px;
  font-weight: 550;
  line-height: 1.5;
  text-transform: uppercase;
  letter-spacing: .025em;
}
.journey-icon {
  flex-shrink: 0;
  margin-bottom: 16px;
  color: var(--blue);
}
.journey-card h3 {
  min-height: 50px;
  margin: 0 0 30px;
  color: var(--ink);
  font-size: 19px;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -.035em;
}
.journey-card p {
  min-height: 52px;
  margin-top: auto;
  color: #414d60;
  font-size: 16px;
  line-height: 1.65;
}
.journey-arrow {
  position: absolute;
  top: calc(50% - 12px);
  right: -29px;
  width: 22px;
  height: 24px;
  color: var(--blue);
  pointer-events: none;
}
@media (max-width: 1100px) and (min-width: 768px) {
  .work-journey { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 28px 32px; }
  .journey-step { grid-column: span 2; }
  .journey-step:nth-child(3) .journey-arrow { display: none; }
  .journey-step:nth-child(n + 4) { grid-column: span 3; }
  .journey-arrow { right: -27px; }
}
@media (max-width: 767px) {
  .work-journey { grid-template-columns: minmax(0, 1fr); gap: 38px; margin-top: 30px; }
  .journey-card { min-height: 0; padding: 24px; }
  .journey-label { margin-bottom: 18px; font-size: 14px; }
  .journey-icon { margin-bottom: 14px; }
  .journey-card h3 { min-height: 0; margin-bottom: 26px; font-size: 21px; }
  .journey-card p { min-height: 0; }
  .journey-arrow { top: auto; right: auto; bottom: -31px; left: calc(50% - 11px); transform: rotate(90deg); }
}
</style>
