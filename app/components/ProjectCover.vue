<script setup lang="ts">
import type { Project } from '~/data/projects'
defineProps<{ project: Project; priority?: boolean; variant?: 'devices' | 'collage' }>()
</script>
<template>
  <div class="project-cover" :class="variant === 'collage' && project.cover ? `cover-${project.slug}` : 'cover-devices'" :style="{ '--project-color': project.color }">
    <template v-if="variant === 'collage' && project.cover">
      <div :id="`cover-title-${project.slug}`" class="cover-heading"><strong>{{ project.title }}</strong><span>{{ project.cover.label }}</span></div>
      <div class="cover-site"><img :src="project.image" :srcset="projectImageSet(project.image)" sizes="(max-width: 767px) 90vw, 560px" :alt="`Страница лендинга «${project.title}»`" width="1440" height="1000" :loading="priority ? 'eager' : 'lazy'"></div>
      <div class="cover-detail"><img :src="project.cover.image" :alt="project.cover.alt" :width="project.cover.width" :height="project.cover.height" :loading="priority ? 'eager' : 'lazy'"></div>
    </template>
    <template v-else>
      <span :id="`cover-title-${project.slug}`" class="sr-only">{{ project.title }}</span><div class="cover-laptop"><div class="cover-laptop-screen"><img :src="project.image" :srcset="projectImageSet(project.image)" sizes="(max-width: 767px) 90vw, 560px" :alt="project.imageAlt || `Сайт «${project.title}» на ноутбуке`" width="1440" height="1000" :loading="priority ? 'eager' : 'lazy'"></div><span class="cover-laptop-base" aria-hidden="true"></span></div>
    </template>
    <div class="cover-mobile"><img :src="project.mobileImage" :srcset="projectImageSet(project.mobileImage)" sizes="(max-width: 767px) 22vw, 160px" :alt="`Мобильная версия ${project.kind === 'vue-app' ? 'приложения' : 'сайта'} «${project.title}»`" width="390" height="844" loading="lazy"><span aria-hidden="true"></span></div>
  </div>
</template>
<style scoped>
.project-cover { position: relative; width: 100%; aspect-ratio: 1.5; overflow: hidden; isolation: isolate; }
.cover-heading { position: absolute; z-index: 3; left: 6%; top: 7%; display: grid; gap: 4px; }
.cover-heading strong { font-size: clamp(24px, 2.5vw, 34px); letter-spacing: -.045em; line-height: 1.15; }
.cover-heading span { color: #3e4b5d; font-size: 14px; line-height: 1.5; }
.cover-site, .cover-detail { position: absolute; overflow: hidden; border-radius: 9px; border: 1px solid #ffffffc9; background: white; box-shadow: 0 12px 30px #25304722; }
.cover-site img { width: 100%; height: auto; }
.cover-detail img { width: 100%; height: 100%; object-fit: contain; }
.cover-mobile { position: absolute; z-index: 4; width: 21%; aspect-ratio: 390 / 844; right: 4%; bottom: -10%; overflow: hidden; border: 4px solid #29313e; border-radius: 19px; background: white; box-shadow: 0 10px 25px #18213530; transform: rotate(5deg); }
.cover-mobile img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
.cover-mobile > span { position: absolute; left: 36%; top: 4px; width: 28%; height: 4px; border-radius: 4px; background: #29313e; }
.cover-turbohub .cover-site { width: 80%; left: -4%; top: 30%; transform: rotate(-6deg); }
.cover-turbohub .cover-detail { width: 55%; height: 49%; right: 5%; top: 24%; transform: rotate(3deg); }
.cover-turbohub .cover-mobile { width: 19%; right: 4%; bottom: -15%; }
.cover-kep { background-image: linear-gradient(130deg, #eae8f3, #f3f1f8); }
.cover-kep .cover-site { width: 65%; left: -24%; top: 36%; transform: rotate(-9deg); }
.cover-kep .cover-detail { width: 77%; height: 47%; right: -7%; top: 31%; transform: rotate(3deg); }
.cover-kep .cover-detail img { object-fit: cover; object-position: right center; }
.cover-kep .cover-mobile { left: 7%; right: auto; bottom: -20%; width: 24%; transform: rotate(-7deg); }
.cover-kep .cover-heading { left: 7%; }
.cover-galochka .cover-detail { width: 77%; height: 68%; left: -2%; bottom: -4%; transform: rotate(-4deg); }
.cover-galochka .cover-site { width: 44%; right: -12%; top: 20%; transform: rotate(9deg); }
.cover-galochka .cover-mobile { right: 5%; bottom: -8%; }
.cover-rpabot .cover-site { width: 70%; left: 6%; top: 29%; transform: rotate(-4deg); }
.cover-rpabot .cover-detail { width: 87%; height: 41%; right: -5%; bottom: 2%; transform: rotate(4deg); border-color: #dce4ee; }
.cover-rpabot .cover-mobile { width: 20%; bottom: -17%; right: 5%; transform: rotate(-6deg); }
.cover-laptop { position: absolute; left: 5%; top: 12%; width: 87%; }
.cover-laptop-screen { aspect-ratio: 16 / 10; overflow: hidden; border: 6px solid #303541; border-top-width: 12px; border-bottom-width: 15px; border-radius: 10px 10px 4px 4px; background: white; box-shadow: 0 10px 25px #17202c24; }
.cover-laptop-screen img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
.cover-laptop-base { position: absolute; left: -4%; right: -4%; bottom: -10px; height: 12px; border-radius: 0 0 40% 40%; background: linear-gradient(#dce1e9, #929dae); }
@media (max-width: 959px) {
  .cover-turbohub .cover-site { top: 38%; }
  .cover-turbohub .cover-detail { top: 35%; }
  .cover-kep .cover-site { top: 42%; }
  .cover-kep .cover-detail { top: 38%; }
  .cover-galochka .cover-detail { height: 61%; }
  .cover-galochka .cover-site { top: 33%; }
  .cover-rpabot .cover-site { top: 38%; }
}
@media (max-width: 959px) and (min-width: 768px) { .cover-heading { top: 5%; } .cover-heading strong { font-size: 24px; } .cover-mobile { border-width: 3px; border-radius: 15px; } }
@media (max-width: 767px) { .cover-heading strong { font-size: clamp(24px, 6vw, 34px); } .cover-mobile { border-width: 3px; border-radius: 15px; } }
@media (max-width: 374px) { .cover-heading { top: 5%; } .cover-heading strong { font-size: 23px; } .cover-heading span { font-size: 14px; } .cover-site, .cover-detail { border-radius: 6px; } .cover-mobile { border-width: 2px; border-radius: 11px; } }
</style>
