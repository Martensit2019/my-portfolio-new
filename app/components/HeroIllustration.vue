<script setup lang="ts">
import { ZoomIn } from '@lucide/vue'
import type { ServiceHeroImage } from '~/data/services'
const props = defineProps<{ image: ServiceHeroImage }>()
const { theme } = useTheme()
const imageSource = computed(() => theme.value === 'light' && props.image.lightSrc ? props.image.lightSrc : props.image.src)
const imageSrcset = computed(() => theme.value === 'light' && props.image.lightSrc ? props.image.lightSrcset : props.image.srcset)
const dialog = ref<HTMLDialogElement>()
const trigger = ref<HTMLButtonElement>()
let previousOverflow: string | undefined
function open() {
  if (!dialog.value || dialog.value.open) return
  previousOverflow = document.documentElement.style.overflow
  dialog.value.showModal()
  document.documentElement.style.overflow = 'hidden'
}
function restoreScroll() {
  if (previousOverflow !== undefined) document.documentElement.style.overflow = previousOverflow
  previousOverflow = undefined
}
function onClose() {
  restoreScroll()
  trigger.value?.focus({ preventScroll: true })
}
onBeforeUnmount(restoreScroll)
</script>
<template>
  <div class="hero-illustration">
    <button ref="trigger" type="button" class="hero-illustration-trigger" :aria-label="`Увеличить иллюстрацию: ${image.alt}`" aria-haspopup="dialog" @click="open">
      <img class="service-hero-image" :src="imageSource" :srcset="imageSrcset" :sizes="image.sizes" :alt="image.alt" :width="image.width" :height="image.height" decoding="async" fetchpriority="high">
      <span class="hero-illustration-zoom" aria-hidden="true"><ZoomIn :size="22" :stroke-width="1.6" /></span>
    </button>
    <dialog ref="dialog" class="hero-image-dialog" aria-label="Увеличенная иллюстрация" @close="onClose" @click="(event: MouseEvent) => { if (event.target === dialog) dialog?.close() }">
      <button type="button" class="hero-image-close" aria-label="Закрыть изображение" autofocus @click="dialog?.close()"><AppIcon name="close" :size="24" /></button>
      <img :src="imageSource" :alt="image.alt" :width="image.width" :height="image.height" class="hero-image-expanded" loading="lazy" decoding="async" @click="dialog?.close()">
    </dialog>
  </div>
</template>
<style scoped>
.hero-illustration { aspect-ratio: 3 / 2; }
.hero-illustration-trigger { position: relative; display: block; width: 100%; aspect-ratio: 3 / 2; margin: 0; padding: 0; border: 0; background: transparent; border-radius: 20px; cursor: zoom-in; }
.service-hero-image { display: block; width: 100%; height: 100%; aspect-ratio: 3 / 2; object-fit: contain; mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent), linear-gradient(0deg, transparent, #000 5%, #000 95%, transparent); mask-composite: intersect; }
.hero-illustration-zoom { position: absolute; right: 16px; bottom: 16px; display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: var(--blue); box-shadow: 0 4px 18px #17202c18; opacity: 0; transition: opacity .18s ease; pointer-events: none; }
.hero-illustration-trigger:hover .hero-illustration-zoom, .hero-illustration-trigger:focus-visible .hero-illustration-zoom { opacity: 1; }
.hero-illustration-trigger:focus-visible { filter: brightness(.96); }
.hero-image-dialog { width: min(1280px, calc(100% - 48px)); max-width: none; max-height: calc(100dvh - 48px); padding: 56px 16px 16px; margin: auto; border: 0; border-radius: 20px; background: var(--bg); overflow: auto; overscroll-behavior: contain; box-shadow: 0 24px 90px #111b4250; }
.hero-image-dialog::backdrop { background: #111b42b8; backdrop-filter: blur(5px); }
.hero-image-close { position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: var(--ink); }
.hero-image-expanded { display: block; width: 100%; height: auto; max-height: calc(100dvh - 120px); object-fit: contain; cursor: zoom-out; }
@media (hover: none) { .hero-illustration-zoom { opacity: 1; } }
@media (max-width: 767px) {
  .hero-image-dialog { width: calc(100% - 16px); max-height: calc(100dvh - 24px); padding: 56px 8px 8px; border-radius: 14px; }
  .hero-image-expanded { max-height: calc(100dvh - 96px); }
  .hero-illustration-zoom { right: 10px; bottom: 10px; }
}
@media (prefers-reduced-motion: reduce) { .hero-illustration-zoom { transition: none; } }
</style>
