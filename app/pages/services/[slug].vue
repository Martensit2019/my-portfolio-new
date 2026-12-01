<script setup lang="ts">
import { servicePages } from '~/data/services'
const route = useRoute()
const data = servicePages[String(route.params.slug)]
if (!data) throw createError({ statusCode: 404, statusMessage: 'Услуга не найдена' })
usePageSeo(data.seoTitle, data.description, `/services/${route.params.slug}`, data.seoImage)
const config = useRuntimeConfig()
useJsonLd({ '@context': 'https://schema.org', '@type': 'Service', name: data.eyebrow, description: data.intro, provider: { '@type': 'Person', name: 'Андрей Спичак', url: config.public.siteUrl } })
</script>
<template><ServiceDetail :data="data" /></template>
