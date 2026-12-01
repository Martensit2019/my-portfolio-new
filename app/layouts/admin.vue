<script setup lang="ts">
import '~/assets/css/admin.css'
import { TooltipProvider, DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import { PanelLeft, Menu, ChevronRight, ChevronsUpDown, LogOut } from '@lucide/vue'
import Sidebar from '~/components/admin/layout/Sidebar.vue'
import ThemeMenu from '~/components/admin/layout/ThemeMenu.vue'
import ConfirmDialog from '~/components/admin/shared/ConfirmDialog.vue'
import Toaster from '~/components/admin/shared/Toaster.vue'
import { AdminPanel } from '~/components/admin/shared'
const route=useRoute(),{session,logout,message}=useAdminApi(),{resolved}=useAdminTheme()
const {data:overview,refresh}=useAdminOverview()
const login=computed(()=>route.path==='/admin/login')
const collapsed=useCookie<boolean>('admin-sidebar-collapsed',{default:()=>false,sameSite:'strict',maxAge:31536000})
const mobile=ref(false),error=ref(''),exiting=ref(false)
const tick=useState('admin-poll-tick',()=>0)
const names:Record<string,string>={'/admin':'Обзор','/admin/leads':'Заявки','/admin/privacy':'Персональные данные','/admin/settings':'Настройки'}
const title=computed(()=>names[route.path]||'Карточка заявки')
provide('ui-portal-target','#admin-portals')
useHead({title:'Управление заявками',meta:[{name:'robots',content:'noindex, nofollow, noarchive'}]})
watch(()=>route.path,()=>{mobile.value=false;error.value=''})
watch([session,login],()=>{if(session.value&&!login.value)void refresh()},{immediate:true})
useAdminPolling(refresh,()=>!login.value)
let timer:ReturnType<typeof setInterval>|undefined,mounted=false
function pulse(){if(!document.hidden&&session.value&&!login.value)tick.value++}
function schedule(){clearInterval(timer);if(mounted&&!document.hidden&&session.value&&!login.value)timer=setInterval(pulse,45000)}
function visibility(){if(!document.hidden)pulse();schedule()}
watch([session,login],schedule)
onMounted(()=>{mounted=true;schedule();document.addEventListener('visibilitychange',visibility)})
onBeforeUnmount(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility)})
async function exit(){if(exiting.value)return;exiting.value=true;try{await logout()}catch(e){error.value=message(e)}finally{exiting.value=false}}
</script>
<template>
<TooltipProvider :delay-duration="200">
<div class="admin-scope ym-disable-keys" :data-theme="resolved">
  <div v-if="login" class="admin-login-shell"><main id="main"><slot /></main><div class="admin-login-theme"><ThemeMenu /></div></div>
  <div v-else class="admin-shell">
<aside class="admin-sidebar" :data-collapsed="collapsed===true"><Sidebar :new-count="overview?.stats.new" /></aside><div class="admin-main">
    <header class="admin-topbar">
<div class="admin-topbar-left"><button class="admin-icon-button admin-desktop-menu-toggle" :aria-label="collapsed?'Развернуть меню':'Свернуть меню'" :aria-expanded="!collapsed" @click="collapsed=!collapsed"><PanelLeft :size="17" /></button><button class="admin-icon-button admin-mobile-menu-toggle" aria-label="Открыть навигацию" :aria-expanded="mobile" @click="mobile=true"><Menu :size="19" /></button><span class="admin-divider" aria-hidden="true" /><nav aria-label="Хлебные крошки" class="admin-breadcrumbs"><NuxtLink to="/admin">Рабочее пространство</NuxtLink><ChevronRight :size="12" /><NuxtLink v-if="route.path.startsWith('/admin/leads/')" to="/admin/leads">Заявки</NuxtLink><ChevronRight v-if="route.path.startsWith('/admin/leads/')" :size="12" /><span aria-current="page">{{ title }}</span></nav></div>
    <div class="admin-topbar-right"><ThemeMenu /><span class="admin-divider" aria-hidden="true" /><DropdownMenuRoot><DropdownMenuTrigger class="admin-profile-trigger" title="Меню пользователя"><span class="sr-only">Меню пользователя </span><div class="admin-avatar">{{ session?.user.login.slice(0,2).toUpperCase() }}</div><span>{{ session?.user.login }}</span><ChevronsUpDown :size="13" /></DropdownMenuTrigger><DropdownMenuPortal to="#admin-portals"><DropdownMenuContent class="admin-menu" align="end" :side-offset="8"><DropdownMenuItem class="admin-menu-item" :disabled="exiting" @select="exit"><LogOut :size="15" />Выйти из кабинета</DropdownMenuItem></DropdownMenuContent></DropdownMenuPortal></DropdownMenuRoot></div>
</header>
    <main id="main" class="admin-content"><p v-if="error" role="alert" class="admin-error">{{ error }}</p><slot /></main>
  </div>
</div><div id="admin-portals" /><AdminPanel v-model="mobile" title="Навигация" description="Управление заявками" side="left"><Sidebar :new-count="overview?.stats.new" /></AdminPanel><ConfirmDialog /><Toaster />
</div>
</TooltipProvider>
</template>



