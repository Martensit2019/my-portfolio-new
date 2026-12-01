<script setup lang="ts">
import { site } from '~/data/site'
import { projectTypeForService, serviceIntents } from '~/utils/lead-intent'
const props = defineProps<{ standalone?: boolean; projectType?: string }>()
const route = useRoute()
const copy = computed(() => {
  const type = props.projectType || projectTypeForService(route.query.service)
  if (type === serviceIntents.frontend) return { title: 'Нужен Vue-разработчик для проекта?', accent: 'Обсудим задачу.', text: 'Пришлите макет, описание задачи или требования к frontend. Обсудим стек, объём работы и сроки, после чего подготовлю предварительную оценку.' }
  if (type === serviceIntents.websites) return { title: 'Обсудим ваш сайт.', accent: 'Начнём с задачи.', text: 'Расскажите о бизнесе и будущем сайте. Предложу формат, состав работ и предварительную стоимость разработки под ключ.' }
  if (type === serviceIntents.telegram) return { title: 'Нужен Telegram-бот с админкой?', accent: 'Давайте обсудим.', text: 'Расскажите, какие задачи должен выполнять бот и что необходимо контролировать через административную панель. Предложу подход к реализации и предварительную оценку.' }
  if (type === serviceIntents.automation) return { title: 'Нужна автоматизация?', accent: 'Разберём процесс.', text: 'Опишите повторяющиеся действия и сервисы, которые используете. Обсудим сценарий и техническую возможность интеграции.' }
  return { title: 'Есть задача или идея?', accent: 'Давайте обсудим.', text: 'Расскажите, что хотите создать, автоматизировать или улучшить. Помогу подобрать подходящее решение.' }
})
</script>
<template><section id="brief" class="contact-section" :class="{ standalone }"><div class="container contact-grid"><div class="contact-copy"><span class="eyebrow">Давайте начнём с разговора</span><h2>{{ copy.title }}<span class="contact-heading-accent">{{ copy.accent }}</span></h2><p>{{ copy.text }}</p><ContactOptions variant="inline" theme="dark" location="contact-section" /><div class="contact-next"><h3>Что будет после обращения</h3><ul><li v-for="item in ['Обсудим вашу задачу и требования.', 'Подберу варианты реализации.', 'Предварительно оценю стоимость и сроки.']" :key="item"><AppIcon name="success" :size="18" /><span>{{ item }}</span></li></ul></div><div class="contact-footnote"><AppIcon name="agreement" :size="18" /><span>{{ site.contractNote }} Без посредников.</span></div></div><LeadForm :project-type="projectType" :show-contact-options="false" heading="Расскажите о проекте" description="Оставьте контакт — обсудим вашу задачу." note="Начнём с обсуждения вашей задачи." action-label="Обсудить проект" /></div></section></template>

<style scoped>
.contact-copy { padding-top: 0; }
.contact-heading-accent { display: block; }
.contact-next { border-top: 1px solid #5a6695; margin-top: 24px; padding-top: 22px; }
.contact-next h3 { margin: 0 0 14px; font-size: 16px; line-height: 1.5; }
.contact-next ul { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.contact-next li { display: flex; align-items: flex-start; gap: 10px; font-size: 14px; line-height: 1.7; color: #dce3ff; }
.contact-next svg { flex-shrink: 0; margin-top: 3px; color: #afbeff; }
.contact-footnote { border-top: 1px solid #5a6695; margin-top: 22px; padding-top: 20px; font-size: 14px; line-height: 1.7; }
.contact-footnote svg { margin-top: 3px; }
@media (max-width: 767px) { .contact-next { margin-top: 20px; padding-top: 18px; } }
.contact-footnote svg { flex-shrink: 0; }
</style>
