<script setup lang="ts">
import{Skeleton}from'~/components/ui/skeleton'
import{Button}from'~/components/ui/button'
withDefaults(defineProps<{pending?:boolean;error?:unknown;hasData?:boolean}>(),{pending:false,error:undefined,hasData:false})
defineEmits<{retry:[]}>();const{message}=useAdminApi()
</script>
<template><div v-if="pending&&!hasData" role="status" aria-label="Загрузка данных"><span class="sr-only">Загрузка…</span><div class="admin-loading-grid"><Skeleton v-for="i in 4" :key="i" class="admin-loading-card" /></div><Skeleton class="h-64 mt-5" /></div><div v-if="error" class="admin-error" role="alert"><p>{{ typeof error==='string'?error:message(error) }}</p><Button variant="outline" size="sm" type="button" @click="$emit('retry')">Повторить</Button></div><slot v-if="hasData||(!pending&&!error)" /></template>
