<script setup lang="ts">
import type { NuxtError } from '#app'
defineProps<{ error: NuxtError }>()
useHead({ htmlAttrs: { lang: 'ru' }, title: 'Страница не найдена — Андрей Спичак', meta: [{ name: 'robots', content: 'noindex' }] })
</script>
<template><main class="error-page"><a href="/" class="brand" aria-label="Андрей Спичак — на главную"><BrandLogo /></a><span class="error-code">{{ error.statusCode }}</span><h1>{{ error.statusCode === 404 ? 'Здесь пока ничего нет.' : 'Не удалось открыть страницу.' }}</h1><p>Вернёмся на главную — там есть проекты, услуги и способ связаться со мной.</p><a href="/" class="button">На главную</a></main></template>
