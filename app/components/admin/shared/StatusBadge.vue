<script setup lang="ts">
import{Badge}from'~/components/ui/badge'
import{statusLabels,notificationLabels}from'#shared/types/admin'
import type{LeadStatus}from'#shared/types/api'
withDefaults(defineProps<{status:string;notification?:boolean}>(),{notification:false})
</script>
<template><Badge variant="outline" class="admin-status" :data-status="status"><span class="admin-status-dot" aria-hidden="true" />{{ notification?notificationLabels[status as keyof typeof notificationLabels]||'Неизвестно':statusLabels[status as LeadStatus]||'Неизвестно' }}</Badge></template>
