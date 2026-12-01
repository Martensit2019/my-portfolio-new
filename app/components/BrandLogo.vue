<script setup lang="ts">
withDefaults(defineProps<{ variant?: 'full' | 'icon'; responsive?: boolean }>(), { variant: 'full', responsive: false })
</script>
<template>
  <span class="brand-mark" :class="{ 'brand-mark--icon': variant === 'icon', 'brand-mark--responsive': responsive }">
    <svg class="brand-as" viewBox="0 0 66 48" fill="none" aria-hidden="true"><path d="M4 40 22 8h9l7 32H28l-1.5-8H17l-4.5 8H4ZM21 24h4L23.5 16 21 24Z" fill="#7776ff" /><path d="M62 10H47c-5 0-9 4-9 9s4 8 9 8h6c2 0 3 1 3 3s-1 3-3 3H36l2 7h15c7 0 12-4 12-10 0-5-4-9-10-9h-7c-2 0-3-1-3-3s1-2 3-2h12l2-6Z" fill="#4e75ff" /></svg>
    <span v-if="variant !== 'icon'" class="brand-wordmark"><strong>Андрей Спичак</strong> <span>Веб-разработчик</span></span>
  </span>
</template>
<style scoped>
.brand-mark { display: flex; align-items: center; gap: 11px; flex-shrink: 0; height: 48px; }
.brand-as { width: 49px; height: 38px; flex-shrink: 0; }
.brand-wordmark { display: grid; gap: 3px; white-space: nowrap; line-height: 1.2; }
.brand-wordmark strong { font-size: 14px; font-weight: 650; letter-spacing: -.035em; }
.brand-wordmark > span { font-size: 10px; color: var(--muted); }
.brand-mark--icon { width: 49px; }
@media (max-width: 374px) { .brand-mark--responsive .brand-wordmark { display: none; } }
</style>
