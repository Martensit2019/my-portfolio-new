<script setup lang="ts">
import type{LeadDetail,LeadRow,LeadPriority,LeadStatus}from'#shared/types/api'
import{statusLabels,priorityLabels,sourceLabels,eventLabels,processingLabels,basisLabels}from'#shared/types/admin'
import{adminDate}from'#shared/utils/admin-format'
import{AdminPageHeader,AdminStatusBadge,AdminPriorityBadge}from'~/components/admin/shared'
import{Button}from'~/components/ui/button'
import{NativeSelect}from'~/components/ui/native-select'
import{Textarea}from'~/components/ui/textarea'
import{ArrowLeft,Archive,ShieldCheck,RefreshCw,StickyNote}from'@lucide/vue'
import LeadSummary from '~/components/admin/LeadSummary.vue'
definePageMeta({layout:'admin',middleware:'admin'})
const route=useRoute(),{request,message,session}=useAdminApi(),{confirm,notify}=useAdminFeedback(),{refresh:refreshOverview}=useAdminOverview()
const path='/leads/'+route.params.id
const{data,pending,error,refresh}=useAdminResource<LeadDetail>('lead-'+route.params.id,()=>request<LeadDetail>(path))
const status=ref<LeadStatus>('new'),priority=ref<LeadPriority>('normal'),note=ref(''),errorMessage=ref(''),notice=ref(''),saving=ref(false),editingNote=ref(''),editedText=ref('')
const selection=useState<LeadRow|null>('admin-sensitive:privacy-selection',()=>null)
const dirty=computed(()=>!!data.value&&(status.value!==data.value.status||priority.value!==data.value.priority||!!note.value||!!editingNote.value))
watch(data,value=>{if(value){status.value=value.status;priority.value=value.priority}},{immediate:true})
async function reload(){if(dirty.value&&!await confirm({title:'Обновить карточку?',description:'Несохранённые изменения статуса и приоритета будут заменены данными сервера.',label:'Обновить'}))return;await refresh()}
async function mutate(action:string,body:Record<string,unknown>,method:'POST'|'PATCH'|'DELETE'='POST'){
  if(saving.value)return false;saving.value=true;errorMessage.value='';notice.value=''
  try{await request(path+action,{method,body});notice.value='Изменения сохранены.';notify('Изменения сохранены.');await refresh();await refreshOverview();return true}catch(e){errorMessage.value=message(e);return false}finally{saving.value=false}
}
async function save(){if(data.value)await mutate('',{status:status.value,priority:priority.value,revision:data.value.updatedAt},'PATCH')}
async function addNote(){if(await mutate('/notes',{content:note.value}))note.value=''}
async function editNote(id:string){if(await mutate('/notes/'+id,{content:editedText.value},'PATCH'))editingNote.value=''}
async function deleteNote(id:string){if(await confirm({title:'Удалить заметку?',description:'Заметка будет удалена без возможности восстановления.',label:'Удалить',danger:true}))await mutate('/notes/'+id,{},'DELETE')}
async function archive(){if(data.value&&await confirm({title:'Архивировать заявку?',description:'Заявка перейдёт в архив. Персональные данные продолжат храниться до установленного срока.',label:'Архивировать'}))await mutate('/archive',{revision:data.value.updatedAt})}
async function privacy(){selection.value=data.value;await navigateTo('/admin/privacy')}
onMounted(refresh)
onBeforeRouteLeave(async()=>!session.value||!dirty.value||await confirm({title:'Покинуть карточку?',description:'В карточке остались несохранённые изменения. Они будут потеряны.',label:'Перейти'}))
</script>
<template>
<section>
<NuxtLink to="/admin/leads" class="admin-link inline-flex gap-1 items-center mb-4"><ArrowLeft :size="13" />К списку заявок</NuxtLink><AdminPageHeader :title="data?.number||'Карточка заявки'" description="Обращение и история работы"><template #actions><Button variant="outline" size="sm" :disabled="pending||saving" @click="reload"><RefreshCw :size="14" />Обновить</Button></template></AdminPageHeader><p v-if="errorMessage" class="admin-error" role="alert">{{ errorMessage }}</p><p v-if="notice" class="admin-success" role="status">{{ notice }}</p><AdminState :pending="pending" :error="error" :has-data="!!data" @retry="reload">
<template v-if="data">
<p v-if="data.processingBlocked" class="admin-warning mb-5">Обработка ограничена или истёк срок хранения. Контакты, описание, ответы и заметки скрыты.<button class="admin-link-button ml-1" @click="privacy">Проверить основания →</button></p><div class="admin-detail-grid">
<div class="admin-detail-main">
<article class="admin-card"><header class="admin-card-heading"><h2>Контакт и задача</h2><div class="admin-actions"><AdminStatusBadge :status="data.status" /><AdminPriorityBadge :priority="data.priority" /></div></header><LeadSummary :lead="data" /></article>
<article v-if="!data.processingBlocked" class="admin-card admin-notes"><header class="admin-card-heading"><h2>Внутренние заметки</h2><StickyNote :size="17" class="admin-muted" /></header><form class="admin-form" @submit.prevent="addNote"><label>Новая заметка<Textarea v-model="note" required maxlength="4000" rows="3" placeholder="Договорённости и следующий шаг…" /></label><div><Button type="submit" size="sm" :disabled="saving||!note.trim()">Добавить заметку</Button></div></form><p v-if="!data.notes.length" class="admin-muted text-xs mt-5">Заметок пока нет.</p><article v-for="item in data.notes" :key="item.id" class="admin-note"><div class="admin-note-heading"><time class="admin-muted text-xs">{{ adminDate(item.createdAt) }}</time><small v-if="item.updatedAt!==item.createdAt">изменено</small></div><form v-if="editingNote===item.id" class="admin-form" @submit.prevent="editNote(item.id)"><label>Текст заметки<Textarea v-model="editedText" required maxlength="4000" /></label><div class="admin-actions"><Button type="submit" size="sm" :disabled="saving">Сохранить заметку</Button><Button type="button" variant="ghost" size="sm" @click="editingNote=''">Отмена</Button></div></form><template v-else><p class="admin-prewrap">{{ item.content }}</p><div class="admin-actions mt-2"><Button variant="ghost" size="sm" :disabled="saving" @click="editingNote=item.id;editedText=item.content">Изменить</Button><Button variant="ghost" size="sm" :disabled="saving" @click="deleteNote(item.id)">Удалить</Button></div></template></article></article>
<article class="admin-card"><header class="admin-card-heading"><h2>История</h2><small>{{ data.history.length }} событий</small></header><ol class="admin-timeline"><li v-for="item in data.history" :key="item.id"><time>{{ adminDate(item.createdAt) }}</time>{{ eventLabels[item.eventType]||'Системное событие' }}<span v-if="item.changes.statusTo"> · {{ statusLabels[item.changes.statusTo as LeadStatus] }}</span><span v-if="item.changes.priorityTo"> · {{ priorityLabels[item.changes.priorityTo as LeadPriority] }}</span></li></ol></article>
</div>
<aside class="admin-detail-aside">
<form class="admin-card admin-form" @submit.prevent="save"><h2>Обработка заявки</h2><label>Статус<NativeSelect v-model="status" aria-label="Статус" :disabled="data.processingBlocked||saving"><option v-for="(label,value) in statusLabels" :key="value" :value="value">{{ label }}</option></NativeSelect></label><label>Приоритет<NativeSelect v-model="priority" aria-label="Приоритет" :disabled="data.processingBlocked||saving"><option v-for="(label,value) in priorityLabels" :key="value" :value="value">{{ label }}</option></NativeSelect></label><Button type="submit" :disabled="saving||data.processingBlocked">{{ saving?'Сохранение…':'Сохранить' }}</Button><Button type="button" variant="outline" :disabled="saving||data.processingBlocked" @click="archive"><Archive :size="14" />Архивировать</Button></form>
<article class="admin-card"><h2 class="mb-4">Сведения</h2><dl class="admin-definition-grid"><div><dt>Изменена</dt><dd>{{ adminDate(data.updatedAt) }}</dd></div><div><dt>Источник</dt><dd>{{ sourceLabels[data.source] }}</dd></div><div><dt>Форма</dt><dd>{{ data.formId||'Вручную' }}</dd></div><div><dt>Страница</dt><dd>{{ data.pagePath||'—' }}</dd></div><div v-for="(value,key) in data.utm" :key="key"><dt>UTM {{ key }}</dt><dd>{{ value }}</dd></div></dl></article>
<article class="admin-card"><h2 class="mb-4">Персональные данные</h2><dl class="admin-definition-grid"><div><dt>Основание</dt><dd>{{ basisLabels[data.legalBasis] }}</dd></div><div><dt>Обработка</dt><dd>{{ processingLabels[data.processingState] }}</dd></div><div><dt>Хранить до</dt><dd>{{ adminDate(data.retentionUntil) }}</dd></div><div v-if="data.legalEvidence"><dt>Подтверждение</dt><dd>{{ data.legalEvidence }}</dd></div></dl><details v-for="consent in data.consents" :key="consent.version" class="admin-consent"><summary>{{ consent.version }} · {{ consent.status==='active'?'Получено':'Отозвано' }}</summary><p>Получено: {{ adminDate(consent.acceptedAt) }}</p><p v-if="consent.revokedAt">Отозвано: {{ adminDate(consent.revokedAt) }}</p><p class="admin-prewrap">{{ consent.documentContent }}</p><small>SHA-256: {{ consent.contentHash }}</small></details><button class="admin-link-button admin-privacy-link" @click="privacy"><ShieldCheck :size="14" />Запросы субъекта →</button></article>
</aside>
</div>
</template>
</AdminState>
</section>
</template>

