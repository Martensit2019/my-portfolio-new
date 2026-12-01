<script setup lang="ts">
import{Inbox}from'@lucide/vue'
withDefaults(defineProps<{title?:string;description?:string}>(),{title:'Пока нет данных',description:''})
</script>
<template><div class="admin-empty"><span class="admin-empty-icon"><Inbox :size="23" aria-hidden="true" /></span><h3>{{ title }}</h3><p v-if="description">{{ description }}</p><slot /></div></template>
