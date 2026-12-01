<script setup lang="ts">
const config = useRuntimeConfig()
const { theme } = useTheme()
const route=useRoute()
const{resolved:adminTheme}=useAdminTheme()
const isAdmin=computed(()=>route.path==='/admin'||route.path.startsWith('/admin/'))
useHead(() => ({ htmlAttrs: { class: isAdmin.value?adminTheme.value:theme.value,'data-admin-theme':isAdmin.value?adminTheme.value:undefined }, meta: [
  { name: 'theme-color', content: isAdmin.value?(adminTheme.value==='dark'?'#09090b':'#f6f7f9'):(theme.value === 'dark' ? '#080c17' : '#f7f8fc') },
  ...(config.public.googleVerification ? [{ name: 'google-site-verification', content: config.public.googleVerification }] : []),
  ...(config.public.yandexVerification ? [{ name: 'yandex-verification', content: config.public.yandexVerification }] : []),
] }))
</script>
<template><div><a class="skip-link" href="#main">Перейти к содержанию</a><NuxtRouteAnnouncer /><NuxtLoadingIndicator color="#4263eb" /><NuxtLayout><NuxtPage /></NuxtLayout></div></template>
