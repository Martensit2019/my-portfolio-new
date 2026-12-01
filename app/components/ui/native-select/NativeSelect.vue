<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { cn } from '~/lib/utils'
defineOptions({inheritAttrs:false})
const props=withDefaults(defineProps<{class?:HTMLAttributes['class']}>(),{class:undefined})
const model=defineModel<string|number>()
</script>
<template><div class="relative min-w-0"><select v-bind="$attrs" v-model="model" :class="cn('admin-select',props.class)"><slot /></select><ChevronDown :size="14" class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /></div></template>

