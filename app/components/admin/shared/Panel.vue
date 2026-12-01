<script setup lang="ts">
import{Dialog,DialogContent,DialogTitle,DialogDescription}from'~/components/ui/dialog'
withDefaults(defineProps<{title:string;description?:string;side?:'center'|'right'|'left'}>(),{description:'',side:'right'})
const open=defineModel<boolean>({default:false})
</script>
<template><Dialog v-model:open="open"><DialogContent :side="side"><header class="admin-panel-heading"><DialogTitle as="h2">{{ title }}</DialogTitle><DialogDescription>{{ description }}</DialogDescription></header><div class="admin-panel-body"><slot /></div><footer v-if="$slots.footer" class="admin-panel-footer"><slot name="footer" /></footer></DialogContent></Dialog></template>
