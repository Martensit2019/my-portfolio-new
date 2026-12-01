<script setup lang="ts">
import type { Project } from '~/data/projects'
defineProps<{ project: Project; priority?: boolean; agency?: boolean; coverVariant?: 'devices' | 'collage' }>()
</script>
<template>
  <article class="project-card" :class="`project-${project.slug}`">
    <NuxtLink :prefetch="false" :to="`/portfolio/${project.slug}`" class="project-visual" :aria-labelledby="project.cover ? `cover-title-${project.slug}` : undefined" :aria-label="project.cover ? undefined : `Открыть кейс: ${project.title}`">
      <ProjectCover :project="project" :priority="priority" :variant="coverVariant" />
      <span class="project-open"><AppIcon name="arrowRight" :size="22" /></span>
    </NuxtLink>
    <div class="project-meta"><span>{{ agency && project.agency ? project.agency.category : project.category }}</span></div>
    <h3><NuxtLink :prefetch="false" :to="`/portfolio/${project.slug}`">{{ agency && project.agency ? project.agency.title : project.title }}</NuxtLink></h3>
    <p v-if="project.subtitle && !agency" class="project-subtitle">{{ project.subtitle }}</p><p v-if="project.projectType" class="project-type">{{ project.projectType }}</p><p>{{ agency && project.agency ? project.agency.description : project.cardTask || project.description }}</p><div v-if="project.kind === 'vue-app'" class="tags"><span v-for="tag in project.tags" :key="tag">{{ tag }}</span></div>
    <ul class="project-features"><li v-for="feature in (project.cardFeatures || project.features.slice(0, 2))" :key="feature"><AppIcon name="check" :size="16" /><span>{{ feature }}</span></li></ul>
    <div class="project-links"><NuxtLink :prefetch="false" :to="`/portfolio/${project.slug}`" class="text-link">{{ project.kind === 'vue-app' ? (agency ? 'Разобрать кейс' : 'Смотреть кейс') : 'Разбор проекта' }}</NuxtLink><a :href="project.legacy" target="_blank" rel="noopener" class="muted-link">{{ project.kind === 'vue-app' ? 'Открыть игру' : project.archived === false ? 'Открыть сайт' : 'Архивное демо' }} <AppIcon name="external" :size="14" /><span class="sr-only">в новой вкладке</span></a><a v-if="agency && project.repositoryUrl" :href="project.repositoryUrl" target="_blank" rel="noopener noreferrer" class="muted-link">GitHub<span class="sr-only"> в новой вкладке</span></a></div>
  </article>
</template>
<style scoped>
.project-card > .project-subtitle { font-weight: 600; margin-top: 8px; }
.project-card > .project-type { font-size: 14px; color: var(--muted); }
.project-card .tags { margin-top: 16px; }
.project-card { display: flex; flex-direction: column; min-width: 0; }
.project-visual { display: block; padding: 0; aspect-ratio: 1.5; overflow: hidden; border: 1px solid #e2e7f0; border-radius: 14px; }
.project-visual:hover { box-shadow: 0 8px 28px #253b7020; }
.project-open { z-index: 5; right: 14px; bottom: 14px; }
.project-meta { margin: 20px 0 7px; font-size: 14px; line-height: 1.6; }
.project-card h3 { font-size: 26px; }
.project-card > p { font-size: 16px; line-height: 1.75; margin-top: 12px; }
.project-features { display: grid; gap: 8px; padding: 0; margin: 16px 0 0; list-style: none; }
.project-features li { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; line-height: 1.65; color: var(--muted); }
.project-features svg { margin-top: 3px; color: var(--blue); flex-shrink: 0; }
.project-links { margin-top: auto; padding-top: 17px; display: flex; gap: 20px; flex-wrap: wrap; }
.project-links a { min-height: 44px; display: inline-flex; align-items: center; font-size: 14px; }
@media (max-width: 767px) { .project-card h3 { font-size: 24px; } }
</style>
