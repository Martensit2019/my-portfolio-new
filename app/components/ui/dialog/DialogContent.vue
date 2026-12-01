<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { DialogPortal,DialogOverlay,DialogContent,DialogClose } from 'reka-ui'
import { X } from '@lucide/vue'
import { cn } from '~/lib/utils'
const props=withDefaults(defineProps<{class?:HTMLAttributes['class'];side?:'center'|'right'|'left';closeLabel?:string}>(),{class:undefined,side:'center',closeLabel:'Закрыть'})
const target=inject<string|undefined>('ui-portal-target',undefined)
</script>
<template><DialogPortal :to="target"><DialogOverlay class="admin-overlay" /><DialogContent :class="cn('admin-dialog',side!=='center'&&'admin-sheet',side==='left'&&'admin-sheet-left',props.class)" :data-side="side"><slot /><DialogClose class="admin-close" :aria-label="closeLabel"><X :size="18" aria-hidden="true" /></DialogClose></DialogContent></DialogPortal></template>
