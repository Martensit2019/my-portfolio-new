<script setup lang="ts">
import{ToastProvider,ToastRoot,ToastTitle,ToastClose,ToastViewport}from'reka-ui'
import{CircleCheck,TriangleAlert,X}from'@lucide/vue'
const{toasts,dismiss}=useAdminFeedback()
</script>
<template><ToastProvider :duration="4500" swipe-direction="right"><ToastRoot v-for="toast in toasts" :key="toast.id" class="admin-toast" :data-kind="toast.kind" @update:open="value=>!value&&dismiss(toast.id)"><component :is="toast.kind==='error'?TriangleAlert:CircleCheck" :size="18" aria-hidden="true" /><ToastTitle>{{ toast.text }}</ToastTitle><ToastClose class="admin-icon-button" aria-label="Закрыть уведомление"><X :size="16" /></ToastClose></ToastRoot><ToastViewport class="admin-toast-viewport" label="Уведомления интерфейса" /></ToastProvider></template>
