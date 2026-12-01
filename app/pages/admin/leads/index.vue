<script setup lang="ts">
import{TabsRoot,TabsList,TabsTrigger}from'reka-ui'
import{Plus,Search,SlidersHorizontal,RefreshCw,ChevronLeft,ChevronRight,X}from'@lucide/vue'
import{Input}from'~/components/ui/input'
import{Button}from'~/components/ui/button'
import{NativeSelect}from'~/components/ui/native-select'
import{AdminPageHeader,AdminPanel}from'~/components/admin/shared'
import QuickView from '~/components/admin/QuickView.vue'
import type{LeadSearch}from'#shared/types/api'
import{statusLabels,priorityLabels,sourceLabels}from'#shared/types/admin'
import{leadTypes}from'#shared/lead-intent'
import{validDateRange}from'#shared/utils/admin-format'
definePageMeta({layout:'admin',middleware:'admin'})
const route=useRoute(),{request,message,session}=useAdminApi(),{refresh:refreshOverview}=useAdminOverview(),{notify}=useAdminFeedback()
const filters=reactive({search:'',status:typeof route.query.status==='string'&&route.query.status in statusLabels?route.query.status:'',priority:'',source:'',serviceType:'',from:'',to:'',sort:'new_first',pageSize:25,page:1})
const draft=reactive({...filters}),filterOpen=ref(false),adding=ref(false),preview=ref(''),dateError=ref(''),fresh=ref(false)
const data=shallowRef<LeadSearch|null>(null),pending=ref(false),error=ref('')
const appliedSearch=ref('')
const count=computed(()=>[filters.status,filters.priority,filters.source,filters.serviceType,filters.from,filters.to].filter(Boolean).length)
const tab=computed({get:()=>['','new','in_discussion','accepted'].includes(filters.status)?filters.status:'custom',set:(value:string|number)=>{filters.status=String(value);void search()}})
let seq=0,controller:AbortController|undefined
function body(){return{...filters,status:filters.status||undefined,priority:filters.priority||undefined,source:filters.source||undefined,serviceType:filters.serviceType||undefined,from:filters.from?new Date(filters.from+'T00:00:00+03:00').toISOString():undefined,to:filters.to?new Date(filters.to+'T23:59:59.999+03:00').toISOString():undefined}}
async function refresh(){
  if(!validDateRange(filters.from,filters.to)){dateError.value='Дата «От» должна быть не позже даты «До».';return}
  const query=body(),current=++seq
  controller?.abort();const activeController=new AbortController();controller=activeController
  pending.value=true;error.value=''
  try{
    const result=await request<LeadSearch>('/leads/search',{method:'POST',body:query,signal:activeController.signal})
    if(current===seq&&session.value){data.value=result;appliedSearch.value=query.search;fresh.value=false}
  }catch(e){if(current===seq&&!activeController.signal.aborted)error.value=message(e)}
  finally{if(current===seq)pending.value=false}
}
async function search(){filters.page=1;await refresh()}
async function page(delta:number){filters.page+=delta;await refresh()}
function openFilters(){Object.assign(draft,filters);dateError.value='';filterOpen.value=true}
async function apply(){if(!validDateRange(draft.from,draft.to)){dateError.value='Дата «От» должна быть не позже даты «До».';return}Object.assign(filters,{status:draft.status,priority:draft.priority,source:draft.source,serviceType:draft.serviceType,from:draft.from,to:draft.to});filterOpen.value=false;await search()}
async function reset(){Object.assign(filters,{search:'',status:'',priority:'',source:'',serviceType:'',from:'',to:''});await search()}
async function saved(){adding.value=false;notify('Заявка создана.');await search();await refreshOverview()}
useAdminPolling(()=>{if(filterOpen.value||adding.value||preview.value||pending.value||filters.search!==appliedSearch.value){fresh.value=true;return}return refresh()})
onMounted(refresh)
onBeforeUnmount(()=>{seq++;controller?.abort();data.value=null})
</script>
<template>
<section>
<AdminPageHeader title="Заявки" :description="data?`${data.total} обращений по текущим условиям`:'Все обращения в одном месте'"><template #actions><Button size="sm" @click="adding=true"><Plus :size="15" />Добавить вручную</Button></template></AdminPageHeader>
<TabsRoot v-model="tab"><TabsList class="admin-tabs-list" aria-label="Быстрый фильтр статуса"><TabsTrigger value="" class="admin-tab">Все</TabsTrigger><TabsTrigger value="new" class="admin-tab">Новые</TabsTrigger><TabsTrigger value="in_discussion" class="admin-tab">В обсуждении</TabsTrigger><TabsTrigger value="accepted" class="admin-tab">Согласованы</TabsTrigger><TabsTrigger v-if="tab==='custom'" value="custom" class="admin-tab">Другой статус</TabsTrigger></TabsList></TabsRoot>
<form class="admin-toolbar" @submit.prevent="search"><div class="admin-search"><Search :size="16" /><Input v-model="filters.search" aria-label="Поиск заявок" placeholder="Номер, имя или контакт…" maxlength="150" /></div><Button type="submit" variant="outline" size="sm" :disabled="pending">Найти</Button><Button type="button" variant="outline" size="sm" @click="openFilters"><SlidersHorizontal :size="14" />Фильтры<span v-if="count" class="admin-filter-count">{{ count }}</span></Button><div class="admin-sort ml-auto"><NativeSelect v-model="filters.sort" aria-label="Сортировка" @change="search"><option value="new_first">Новые сначала</option><option value="created_desc">Последние сначала</option><option value="created_asc">Старые сначала</option></NativeSelect></div><button type="button" class="admin-icon-button" aria-label="Обновить заявки" :disabled="pending" @click="refresh"><RefreshCw :size="16" :class="{'animate-spin':pending}" /></button></form>
<div v-if="count||filters.search" class="admin-filter-chips"><span v-if="filters.status" class="admin-filter-chip">{{ statusLabels[filters.status as keyof typeof statusLabels] }}</span><span v-if="filters.priority" class="admin-filter-chip">{{ priorityLabels[filters.priority as keyof typeof priorityLabels] }}</span><span v-if="filters.source" class="admin-filter-chip">{{ sourceLabels[filters.source as keyof typeof sourceLabels] }}</span><span v-if="filters.serviceType" class="admin-filter-chip">{{ filters.serviceType }}</span><span v-if="filters.from||filters.to" class="admin-filter-chip">{{ filters.from||'Начало' }} — {{ filters.to||'Сегодня' }}</span><button class="admin-filter-chip" @click="reset"><X :size="12" />Сбросить</button></div>
<div v-if="fresh" class="admin-inline-note">Доступно обновление списка.<button class="admin-link-button ml-auto" @click="refresh">Обновить</button></div>
<AdminState :pending="pending" :error="error" :has-data="!!data" @retry="refresh"><div v-if="data" class="admin-card admin-table-card" :aria-busy="pending"><AdminLeadTable :items="data.items" @preview="preview=$event" /><footer class="admin-pagination"><span>{{ data.total?`${(data.page-1)*data.pageSize+1}–${Math.min(data.page*data.pageSize,data.total)} из ${data.total}`:'0 заявок' }}</span><div class="admin-pagination-controls"><NativeSelect v-model="filters.pageSize" aria-label="На странице" @change="search"><option :value="10">10</option><option :value="25">25</option><option :value="50">50</option></NativeSelect><span>{{ data.page }} / {{ Math.max(1,Math.ceil(data.total/data.pageSize)) }}</span><Button size="icon" variant="outline" aria-label="Предыдущая страница" :disabled="pending||filters.page<=1" @click="page(-1)"><ChevronLeft :size="15" /></Button><Button size="icon" variant="outline" aria-label="Следующая страница" :disabled="pending||filters.page*filters.pageSize>=data.total" @click="page(1)"><ChevronRight :size="15" /></Button></div></footer></div></AdminState>
<AdminPanel v-model="filterOpen" title="Фильтры заявок" description="Уточните условия отбора. Поиск не сохраняется в адресе."><form id="lead-filters" class="admin-form" @submit.prevent="apply"><label>Статус<NativeSelect v-model="draft.status" aria-label="Статус"><option value="">Все статусы</option><option v-for="(label,value) in statusLabels" :key="value" :value="value">{{ label }}</option></NativeSelect></label><label>Приоритет<NativeSelect v-model="draft.priority" aria-label="Приоритет"><option value="">Любой</option><option v-for="(label,value) in priorityLabels" :key="value" :value="value">{{ label }}</option></NativeSelect></label><label>Источник<NativeSelect v-model="draft.source" aria-label="Источник"><option value="">Все источники</option><option v-for="(label,value) in sourceLabels" :key="value" :value="value">{{ label }}</option></NativeSelect></label><label>Услуга<NativeSelect v-model="draft.serviceType" aria-label="Услуга"><option value="">Все услуги</option><option v-for="type in leadTypes" :key="type">{{ type }}</option></NativeSelect></label><div class="admin-form-row"><label>От<Input v-model="draft.from" type="date" /></label><label>До<Input v-model="draft.to" type="date" /></label></div><p v-if="dateError" role="alert" class="admin-error">{{ dateError }}</p></form><template #footer><Button variant="outline" @click="filterOpen=false">Отмена</Button><Button form="lead-filters" type="submit">Применить</Button></template></AdminPanel>
<AdminPanel v-model="adding" title="Новая заявка" description="Добавьте обращение из переписки или другого источника."><AdminManualLead v-if="adding" @saved="saved" /></AdminPanel><QuickView v-model="preview" />
</section>
</template>


