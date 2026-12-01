<script setup lang="ts">
import{DropdownMenuRoot,DropdownMenuTrigger,DropdownMenuPortal,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator}from'reka-ui'
import{Ellipsis,PanelRight,ExternalLink,Copy,ShieldCheck}from'@lucide/vue'
import type{LeadRow}from'#shared/types/api'
const props=defineProps<{lead:LeadRow}>(),emit=defineEmits<{preview:[id:string]}>()
const{notify}=useAdminFeedback()
const selection=useState<LeadRow|null>('admin-sensitive:privacy-selection',()=>null)
async function copy(){try{await navigator.clipboard.writeText(props.lead.contact);notify('Контакт скопирован.')}catch{notify('Не удалось скопировать контакт. Откройте карточку.','error')}}
async function privacy(){selection.value=props.lead;await navigateTo('/admin/privacy')}
</script>
<template><DropdownMenuRoot><DropdownMenuTrigger class="admin-icon-button" :aria-label="`Действия ${lead.number}`"><Ellipsis :size="17" /></DropdownMenuTrigger><DropdownMenuPortal to="#admin-portals"><DropdownMenuContent class="admin-menu" align="end" :side-offset="6"><DropdownMenuItem class="admin-menu-item" @select="emit('preview',lead.id)"><PanelRight :size="15" />Быстрый просмотр</DropdownMenuItem><DropdownMenuItem as-child class="admin-menu-item"><NuxtLink :to="`/admin/leads/${lead.id}`"><ExternalLink :size="15" />Открыть карточку</NuxtLink></DropdownMenuItem><DropdownMenuItem class="admin-menu-item" :disabled="!lead.contact||lead.processingState==='restricted'" @select="copy"><Copy :size="15" />Копировать контакт</DropdownMenuItem><DropdownMenuSeparator class="admin-menu-separator" /><DropdownMenuItem class="admin-menu-item" @select="privacy"><ShieldCheck :size="15" />Персональные данные</DropdownMenuItem></DropdownMenuContent></DropdownMenuPortal></DropdownMenuRoot></template>
