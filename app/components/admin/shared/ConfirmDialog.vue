<script setup lang="ts">
import{AlertDialogRoot,AlertDialogPortal,AlertDialogOverlay,AlertDialogContent,AlertDialogTitle,AlertDialogDescription,AlertDialogCancel}from'reka-ui'
import{Button}from'~/components/ui/button'
const{confirmation,resolveConfirmation}=useAdminFeedback()
const target=inject<string|undefined>('ui-portal-target',undefined)
</script>
<template><AlertDialogRoot :open="!!confirmation" @update:open="value=>!value&&resolveConfirmation(false)"><AlertDialogPortal :to="target"><AlertDialogOverlay class="admin-overlay" /><AlertDialogContent class="admin-dialog admin-confirm"><AlertDialogTitle as="h2">{{ confirmation?.title }}</AlertDialogTitle><AlertDialogDescription class="admin-muted">{{ confirmation?.description }}</AlertDialogDescription><div class="admin-actions justify-end mt-6"><AlertDialogCancel as-child><Button variant="outline" @click="resolveConfirmation(false)">Отмена</Button></AlertDialogCancel><Button :variant="confirmation?.danger?'destructive':'default'" @click="resolveConfirmation(true)">{{ confirmation?.label||'Подтвердить' }}</Button></div></AlertDialogContent></AlertDialogPortal></AlertDialogRoot></template>

