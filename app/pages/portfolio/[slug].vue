<script setup lang="ts">
import { projects } from '~/data/projects'
import { contactLink, projectTypeForService } from '~/utils/lead-intent'
const route = useRoute()
const project = projects.find(p => p.slug === route.params.slug)
if (!project) throw createError({ statusCode: 404, statusMessage: 'Проект не найден' })
usePageSeo(project.seoTitle || `${project.title} — ${project.category}`, project.seoDescription || `${project.description} Кейс из портфолио Андрея Спичака: задача, особенности интерфейса и демонстрация.`, `/portfolio/${project.slug}`, project.image)
const config = useRuntimeConfig()
useJsonLd({ '@context': 'https://schema.org', '@type': 'CreativeWork', name: project.title, description: project.description, url: `${config.public.siteUrl.replace(/\/$/, '')}/portfolio/${project.slug}`, image: new URL(project.image, config.public.siteUrl).href, author: { '@type': 'Person', name: 'Андрей Спичак' } })
const isApplication = project.kind === 'vue-app'
const nextProject = isApplication ? projects.find(p => p.slug === 'turbohub')! : projects[(projects.indexOf(project) + 1) % projects.length]!
</script>
<template><div :class="{ 'application-case': isApplication }"><section class="page-hero case-hero"><div class="container"><span class="eyebrow">{{ project.eyebrow || project.category }}</span><div class="page-heading-row"><div><h1>{{ project.heroTitle || project.title }}</h1><p class="page-intro">{{ project.heroDescription || project.description }}</p></div><div class="case-demo-actions"><a :href="project.demoUrl" :class="isApplication ? 'button' : 'button button-outline'" target="_blank" rel="noopener noreferrer">{{ isApplication ? 'Попробовать игру' : 'Открыть демо' }} <AppIcon name="external" :size="17" /></a><a v-if="project.repositoryUrl" :href="project.repositoryUrl" class="button button-outline" target="_blank" rel="noopener noreferrer">Исходный код на GitHub</a></div></div><div class="tags"><span v-for="tag in (isApplication ? project.technologies : project.tags)" :key="tag">{{ tag }}</span></div></div></section><div class="container"><div class="case-cover" :style="{ background: project.color }"><div class="project-browser"><div class="browser-bar"><span></span><span></span><span></span><span class="browser-address">{{ project.title }}</span></div><img :src="project.image" :srcset="projectImageSet(project.image)" sizes="(max-width: 767px) 90vw, 1240px" :alt="project.imageAlt || `Интерфейс сайта «${project.title}»`" width="1440" height="1000" fetchpriority="high"></div></div></div><section class="section"><div class="container case-detail-grid"><aside class="case-facts"><div><span>Моя роль</span><strong>{{ project.role }}</strong></div><div><span>Технологии</span><strong>{{ project.technologies.join(' · ') }}</strong></div><div><span>Формат</span><strong>{{ project.projectType || project.category }}</strong></div><div class="case-audience-actions"><NuxtLink v-if="!isApplication" :prefetch="false" :to="contactLink('websites')" class="button">Обсудить сайт</NuxtLink><NuxtLink :prefetch="false" :to="contactLink('frontend')" class="button button-outline">Оценить задачу</NuxtLink></div></aside><div class="case-story"><span class="eyebrow">О проекте</span><template v-if="isApplication"><h2>Не просто игровое поле, а приложение с собственной логикой</h2><p>{{ project.solution }}</p><h2>Что я хотел реализовать</h2><p>{{ project.task }}</p><h2>Что сделал самостоятельно</h2><p>{{ project.role }}</p><h2>Как устроено приложение</h2></template><template v-else><h2>Бизнес-задача</h2><p class="large-text">{{ project.task }}</p><h2>Структура и тексты</h2><p>{{ project.solution }}</p><h2>Техническая реализация</h2><ul class="check-list"><li v-for="feature in project.technicalFeatures" :key="feature"><AppIcon name="check" :size="20" />{{ feature }}</li></ul></template><template v-for="section in project.narrative" :key="section.title"><h3 class="case-narrative-title">{{ section.title }}</h3><p>{{ section.text }}</p></template><template v-if="project.capabilities"><h2>Что умеет приложение</h2><div class="case-capabilities"><article v-for="item in project.capabilities" :key="item.title"><h3>{{ item.title }}</h3><p>{{ item.text }}</p></article></div></template><h2>Интерфейс на разных экранах</h2><div class="case-gallery"><figure v-for="shot in project.screenshots" :key="shot.src" :class="'case-shot-' + shot.kind"><a :href="shot.src" class="case-shot-frame" target="_blank" rel="noopener noreferrer" :aria-label="'Открыть изображение: ' + shot.alt"><span v-if="shot.kind === 'desktop'" class="case-shot-toolbar" aria-hidden="true"><span class="case-shot-dots"><i></i><i></i><i></i></span><span>{{ project.title }}</span><AppIcon name="external" :size="12" /></span><span v-else class="case-shot-speaker" aria-hidden="true"></span><img :src="shot.src" :alt="shot.alt" :width="shot.width" :height="shot.height" loading="lazy"></a><figcaption><AppIcon :name="shot.kind === 'mobile' ? 'phone' : 'laptop'" :size="15" />{{ shot.caption || (shot.kind === 'mobile' ? 'Мобильная версия' : 'Версия для компьютера') }}</figcaption></figure></div><h2>{{ isApplication ? 'Результат разработки' : 'Результат' }}</h2><p>{{ project.result }}</p><p v-if="project.isArchive" class="case-disclaimer">Это более ранняя работа. Демо сохранено для знакомства с реализацией; старые формы отключены.</p><p v-else-if="!isApplication" class="case-disclaimer">В кейсе показана работа над сайтом продукта: структура, тексты, адаптивный интерфейс и подключение CRM-формы.</p><div class="case-result-actions"><a :href="project.demoUrl" :class="isApplication ? 'button' : 'text-link'" target="_blank" rel="noopener noreferrer">{{ isApplication ? 'Открыть игру' : 'Посмотреть демонстрацию' }} <AppIcon name="external" :size="16" /></a><a v-if="project.repositoryUrl" :href="project.repositoryUrl" class="button button-outline" target="_blank" rel="noopener noreferrer">Посмотреть GitHub</a></div><NuxtLink to="/portfolio" class="text-link case-back">Вернуться к каталогу проектов</NuxtLink></div></div></section><section class="next-project"><div class="container"><span class="eyebrow">Следующий проект</span><NuxtLink :to="`/portfolio/${nextProject.slug}`"><h2>{{ nextProject.title }}</h2><span class="round-link"><AppIcon name="plus" :size="28" /></span></NuxtLink></div></section><ContactSection :project-type="isApplication ? projectTypeForService('frontend') : undefined" /></div></template>

<style scoped>
.application-case .case-cover { max-height: none; padding-bottom: 24px; }
.application-case .case-cover .project-browser { max-width: 1000px; margin-inline: auto; }
.application-case .case-cover img { display: block; height: auto; }
.application-case .case-gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.application-case .case-shot-mobile { max-width: 260px; }
@media (max-width: 479px) { .application-case .case-gallery { grid-template-columns: 1fr; } }

.case-demo-actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.case-demo-actions .button { white-space: normal; text-align: center; }
.case-result-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }
.case-back { display: inline-flex; margin-top: 28px; }
.case-capabilities { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 24px 0 40px; }
.case-capabilities article { border: 1px solid var(--line); padding: 22px; border-radius: var(--radius); background: white; }
.case-capabilities h3 { font-size: 19px; margin-bottom: 12px; }
.case-capabilities p { font-size: 16px; }
.case-story, .case-facts { min-width: 0; }
@media (max-width: 767px) { .case-capabilities { grid-template-columns: 1fr; } }

.case-narrative-title { margin: 28px 0 12px; font-size: 22px; }
.case-gallery { display: grid; grid-template-columns: minmax(0, 1fr) minmax(120px, 160px); align-items: end; gap: 24px; margin: 24px 0 36px; padding: 28px; border: 1px solid var(--line); border-radius: var(--radius); background: #eef1f9; }
.case-gallery figure { min-width: 0; margin: 0; }
.case-shot-frame { display: block; overflow: hidden; border: 1px solid #d4dbea; border-radius: 10px; background: white; box-shadow: 0 8px 24px #202d640c; }
.case-shot-frame:focus-visible { outline: 2px solid var(--blue); outline-offset: 5px; }
.case-shot-frame:hover { border-color: #9aa9da; }
.case-shot-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 28px; padding: 6px 10px; background: #fafbfe; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 10px; }
.case-shot-dots { display: flex; gap: 4px; }
.case-shot-dots i { width: 5px; height: 5px; border-radius: 50%; background: #c5cde0; }
.case-shot-desktop .case-shot-frame { position: relative; overflow: visible; margin: 0 10px 10px; padding: 6px; border: 1px solid #333e56; border-radius: 12px 12px 4px 4px; background: #263147; box-shadow: 0 12px 24px #202d6418; }
.case-shot-desktop .case-shot-frame::after { content: ''; position: absolute; left: -11px; right: -11px; bottom: -10px; height: 10px; border: 1px solid #aab5cb; border-radius: 2px 2px 12px 12px; background: linear-gradient(#e0e5ee, #b6c1d4); }
.case-shot-desktop .case-shot-frame::before { content: ''; position: absolute; z-index: 1; bottom: -5px; left: 39%; width: 22%; height: 4px; border-radius: 0 0 5px 5px; background: #96a3bb; }
.case-shot-desktop .case-shot-toolbar { border-radius: 6px 6px 0 0; }
.case-shot-desktop img { border-radius: 0 0 2px 2px; }
.case-shot-mobile .case-shot-frame { position: relative; padding: 18px 5px 16px; border: 1px solid #333e56; border-radius: 24px; background: #263147; box-shadow: 0 10px 24px #202d6418; }
.case-shot-mobile .case-shot-frame::after { content: ''; position: absolute; bottom: 6px; left: 34%; width: 32%; height: 3px; border-radius: 9px; background: #b6c1d4; }
.case-shot-speaker { position: absolute; top: 7px; left: calc(50% - 14px); width: 28px; height: 3px; border-radius: 9px; background: #7e8ba5; }
.case-gallery img { display: block; width: 100%; height: auto; border: 0; border-radius: 0; }
.case-shot-mobile img { border-radius: 14px; }
.case-gallery figcaption { display: flex; align-items: center; justify-content: center; gap: 7px; margin-top: 14px; font-size: 12px; line-height: 1.6; color: var(--muted); text-align: center; }
.case-gallery figcaption svg { flex-shrink: 0; }
@media (max-width: 600px) { .case-gallery { padding: 18px; gap: 18px; grid-template-columns: minmax(0, 1fr) 120px; } }
@media (max-width: 479px) { .case-gallery { grid-template-columns: 1fr; padding: 20px; gap: 26px; } .case-shot-mobile { width: min(180px, 100%); justify-self: center; } }
.case-audience-actions { display: grid; gap: 12px; }
.case-audience-actions .button { margin: 0; width: 100%; }
</style>
