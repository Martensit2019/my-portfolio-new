<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {cn}from'~/lib/utils'
const props=withDefaults(defineProps<{class?:HTMLAttributes['class']}>(),{class:undefined})
</script>
<template><div :class="cn('admin-table-wrap',props.class)"><table class="admin-table"><slot /></table></div></template>
