<script setup lang="ts">
import { agenciesPage } from '~/data/services'
usePageSeo(agenciesPage.seoTitle, agenciesPage.description, '/for-agencies', agenciesPage.seoImage)
const config = useRuntimeConfig()
useJsonLd({ '@context': 'https://schema.org', '@type': 'Service', name: agenciesPage.eyebrow, serviceType: 'Frontend-разработка на Vue 3 и TypeScript', description: agenciesPage.intro, url: `${config.public.siteUrl.replace(/\/$/, '')}/for-agencies`, provider: { '@type': 'Person', name: 'Андрей Спичак', url: config.public.siteUrl } })
</script>
<template><ServiceDetail :data="agenciesPage" /></template>
