<script setup lang="ts">
import{Badge}from'~/components/ui/badge'
import{priorityLabels}from'#shared/types/admin'
import type{LeadPriority}from'#shared/types/api'
import{ArrowUp,ChevronsUp,Minus,ArrowDown}from'@lucide/vue'
defineProps<{priority:LeadPriority}>()
const icons={low:ArrowDown,normal:Minus,high:ArrowUp,urgent:ChevronsUp}
</script>
<template><Badge variant="outline" class="admin-priority" :data-priority="priority"><component :is="icons[priority]" :size="12" aria-hidden="true" />{{ priorityLabels[priority] }}</Badge></template>
