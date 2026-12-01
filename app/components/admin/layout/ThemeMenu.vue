<script setup lang="ts">
import { Sun,Moon } from '@lucide/vue'
const{resolved,toggleTheme}=useAdminTheme()
const label=computed(()=>resolved.value==='dark'?'Включить светлую тему':'Включить тёмную тему')
</script>
<template><button type="button" class="admin-icon-button admin-theme-toggle" :aria-label="label" :title="label" :aria-pressed="resolved==='light'" @click="toggleTheme"><component :is="resolved==='dark'?Sun:Moon" :size="18" :stroke-width="1.7" aria-hidden="true" /></button></template>
