<script setup lang="ts">
import type { ServicePageData } from '~/data/services'
import { projects } from '~/data/projects'
import { contactLink, projectTypeForService } from '~/utils/lead-intent'
const props = defineProps<{ data: ServicePageData }>()
const examples = computed(() => props.data.projectSlugs.flatMap(slug => projects.find(project => project.slug === slug) || []))
</script>
<template>
  <div>
    <section class="page-hero service-page-hero">
      <div class="container">
      <div class="service-hero-grid"><div><span class="eyebrow">{{ data.eyebrow }}</span><h1>{{ data.title }}</h1><p class="page-intro">{{ data.intro }}</p><p v-if="data.introFact" class="service-fact">{{ data.introFact }}</p><NuxtLink :prefetch="false" :to="contactLink(data.intent)" class="button" :data-event="data.intent === 'frontend' ? 'service_frontend_click' : data.intent === 'websites' ? 'service_websites_click' : 'service_telegram_click'">{{ data.cta }} <AppIcon name="plus" :size="19" /></NuxtLink><p v-if="data.ctaNote" class="service-cta-note">{{ data.ctaNote }}</p></div><HeroIllustration class="service-hero-visual" :image="data.heroImage" /></div>
      </div>
    </section>
    <section v-if="data.expertise" class="section technology-section"><div class="container"><h2>{{ data.expertise.title }}</h2><p class="technology-intro">{{ data.expertise.intro }}</p><div class="technology-grid"><article v-for="item in data.expertise.items" :key="item.title"><h3>{{ item.title }}</h3><p>{{ item.text }}</p></article></div></div></section>
    <section class="section"><div class="container"><span class="eyebrow">Что входит в работу</span><h2>{{ data.heading }}</h2><div class="detail-grid"><article v-for="item in data.items" :key="item.title" class="detail-card"><AppIcon name="check" :size="23" /><h3>{{ item.title }}</h3><p>{{ item.text }}</p></article></div><div class="outcome-panel"><div><span class="eyebrow">Подход и результат</span><h3>{{ data.outcome }}</h3></div><p>{{ data.note }}</p></div><aside v-if="data.aiNote" class="service-callout"><h3>{{ data.aiNote.title }}</h3><p>{{ data.aiNote.text }}</p></aside><aside v-if="data.costFactors" class="service-callout service-cost"><div><h3>От чего зависит стоимость сайта</h3><ul><li v-for="factor in data.costFactors" :key="factor">{{ factor }}</li></ul><p>Обсудим объём и требования, затем подготовлю предварительную оценку.</p></div><NuxtLink :prefetch="false" :to="contactLink(data.intent)" class="button button-outline">Получить предварительную оценку</NuxtLink></aside></div></section>
    <section class="section process-section"><div class="container"><span class="eyebrow">Как будем работать</span><h2>{{ data.processHeading || 'Понятный процесс. Согласованный результат.' }}</h2><WorkProcess :steps="data.process" /></div></section>
    <section class="section"><div class="container"><div class="section-heading"><div><span class="eyebrow">Реальные проекты</span><h2>{{ data.projectsHeading }}</h2></div><NuxtLink :prefetch="false" to="/portfolio" class="button button-outline">Все проекты</NuxtLink></div><h3 v-if="data.projectsIntroHeading" class="service-projects-subheading">{{ data.projectsIntroHeading }}</h3><p class="service-projects-intro">{{ data.projectsIntro }}</p><div class="projects-grid"><ProjectCard v-for="project in examples" :key="project.slug" :project="project" :agency="data.intent === 'frontend'" /></div></div></section>
    <ContactSection :project-type="projectTypeForService(data.intent)" />
  </div>
</template>
<style scoped>
.service-projects-subheading { font-size: 22px; margin-bottom: 28px; }
.service-hero-grid { grid-template-columns: minmax(0, 1.06fr) minmax(0, .94fr); align-items: start; gap: 25px; }
.service-hero-grid > div { min-width: 0; }
.service-page-hero h1 { overflow-wrap: normal; hyphens: none; }
.service-projects-intro { max-width: 800px; margin: -16px 0 32px; font-size: 16px; line-height: 1.8; }
.service-hero-visual { display: block; width: 100%; margin-top: 56px; }
@media (min-width: 1440px) { .service-hero-visual { width: calc(100% + 80px); max-width: none; } }
@media (max-width: 959px) {
  .service-hero-grid { grid-template-columns: minmax(0, 1fr); gap: 32px; }
  .service-hero-visual { max-width: 520px; margin: 0 auto; }
}
.service-cta-note { font-size: 14px; max-width: 620px; margin-top: 16px; line-height: 1.7; }
.service-fact { margin-top: 20px; font-size: 16px; font-weight: 600; color: var(--ink); }
.technology-section { padding-bottom: 0; }
.technology-intro { max-width: 760px; margin-top: 20px; }
.technology-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin-top: 30px; }
.technology-grid article { padding: 26px; border: 1px solid var(--line); border-radius: var(--radius); background: white; }
.technology-grid h3 { font-size: 22px; margin-bottom: 12px; }
.technology-grid p { font-size: 16px; line-height: 1.8; }
.service-callout { margin-top: 28px; padding: 28px; border: 1px solid var(--line); border-radius: var(--radius); background: #fff; }
.service-callout h3 { font-size: 22px; margin-bottom: 12px; }
.service-callout p { font-size: 16px; line-height: 1.8; max-width: 900px; }
.service-cost { display: flex; align-items: center; justify-content: space-between; gap: 30px; }
.service-cost ul { display: flex; flex-wrap: wrap; gap: 8px 20px; padding: 0; margin: 15px 0; list-style: none; font-size: 14px; color: var(--muted); }
.service-cost .button { max-width: 320px; flex-shrink: 0; }
@media (max-width: 767px) { .service-projects-intro { margin-top: 0; } }
@media (max-width: 767px) { .technology-grid { grid-template-columns: 1fr; } .service-cost { align-items: stretch; flex-direction: column; } .service-cost .button { max-width: none; width: 100%; } .service-callout { padding: 24px; } }
@media (max-width: 389px) { .service-page-hero h1 { font-size: clamp(1.8rem, 9vw, 2.1rem); } }
</style>
