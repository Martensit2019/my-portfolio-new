<script setup lang="ts">
import type{LeadDetail}from'#shared/types/api'
import{AdminPanel,AdminStatusBadge,AdminPriorityBadge}from'~/components/admin/shared'
import{Button}from'~/components/ui/button'
import LeadSummary from './LeadSummary.vue'
const id=defineModel<string>({default:''}),{request,message,session}=useAdminApi()
const data=shallowRef<LeadDetail|null>(null),pending=ref(false),error=ref('')
let seq=0
async function load(value:string){const current=++seq;data.value=null;error.value='';if(!value)return;pending.value=true;try{const result=await request<LeadDetail>('/leads/'+value);if(current===seq&&session.value)data.value=result}catch(e){if(current===seq)error.value=message(e)}finally{if(current===seq)pending.value=false}}
watch(id,load,{immediate:true})
onBeforeUnmount(()=>{seq++;data.value=null})
</script>
<template><AdminPanel :model-value="!!id" :title="data?.number||'Быстрый просмотр'" description="Краткая информация по обращению" @update:model-value="value=>{if(!value)id=''}"><AdminState :pending="pending" :error="error" @retry="load(id)"><template v-if="data"><div class="admin-actions mb-6"><AdminStatusBadge :status="data.status" /><AdminPriorityBadge :priority="data.priority" /></div><p v-if="data.processingBlocked" class="admin-warning mb-5">Обработка ограничена. Содержимое заявки скрыто.</p><LeadSummary :lead="data" /><section class="mt-6"><h3>Последняя заметка</h3><p class="admin-prewrap mt-2">{{ data.notes[0]?.content||'Заметок пока нет.' }}</p></section></template></AdminState><template #footer><Button variant="outline" @click="id=''">Закрыть</Button><Button v-if="data" as-child><NuxtLink :to="`/admin/leads/${data.id}`">Открыть карточку →</NuxtLink></Button></template></AdminPanel></template>
