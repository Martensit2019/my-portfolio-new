<script setup lang="ts">
import { LayoutDashboard, Inbox, ShieldCheck, Settings2, ArrowUpRight } from '@lucide/vue'
import { TooltipRoot,TooltipTrigger,TooltipPortal,TooltipContent } from 'reka-ui'
withDefaults(defineProps<{newCount?:number}>(),{newCount:undefined})
const route=useRoute(),{session}=useAdminApi()
const groups=[{label:'Рабочее пространство',items:[{to:'/admin',label:'Обзор',icon:LayoutDashboard},{to:'/admin/leads',label:'Заявки',icon:Inbox}]},{label:'Управление',items:[{to:'/admin/privacy',label:'Персональные данные',icon:ShieldCheck},{to:'/admin/settings',label:'Настройки',icon:Settings2}]}]
function active(to:string){return to==='/admin'?route.path===to:route.path.startsWith(to)}
</script>
<template><NuxtLink to="/admin" class="admin-brand"><span class="admin-brand-mark">a.</span><span class="admin-brand-text"><strong>Portfolio</strong><small>Управление заявками</small></span></NuxtLink><nav aria-label="Административная навигация"><div v-for="group in groups" :key="group.label" class="admin-nav-group"><p class="admin-nav-label">{{ group.label }}</p><TooltipRoot v-for="item in group.items" :key="item.to"><TooltipTrigger as-child><NuxtLink :to="item.to" class="admin-nav-link" :aria-current="active(item.to)?'page':undefined" :title="item.label"><component :is="item.icon" :size="17" /><span class="admin-nav-label-text">{{ item.label }}</span><span v-if="item.to==='/admin/leads'&&newCount" class="admin-count" :aria-label="`Новых: ${newCount}`">{{ newCount }}</span></NuxtLink></TooltipTrigger><TooltipPortal to="#admin-portals"><TooltipContent class="admin-tooltip" side="right" :side-offset="12">{{ item.label }}</TooltipContent></TooltipPortal></TooltipRoot></div></nav><div class="admin-sidebar-bottom"><NuxtLink to="/" target="_blank" rel="noopener" class="admin-nav-link" aria-label="Открыть сайт в новой вкладке"><ArrowUpRight :size="17" /><span class="admin-nav-label-text">Открыть сайт</span></NuxtLink><div class="admin-sidebar-user"><span class="admin-avatar">{{ session?.user.login.slice(0,2).toUpperCase() }}</span><div class="admin-sidebar-user-text"><strong>{{ session?.user.login }}</strong><small>Администратор</small></div></div></div></template>



