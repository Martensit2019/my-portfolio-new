<script setup lang="ts">
import{Inbox,Sparkles,MessagesSquare,CheckCheck,RefreshCw,ArrowUpRight,Clock3,TriangleAlert}from'@lucide/vue'
import{TooltipRoot,TooltipTrigger,TooltipPortal,TooltipContent}from'reka-ui'
import{AdminPageHeader,AdminEmptyState,AdminStatusBadge}from'~/components/admin/shared'
import{Button}from'~/components/ui/button'
import{NativeSelect}from'~/components/ui/native-select'
import{sourceLabels}from'#shared/types/admin'
import{adminNumber,adminDate}from'#shared/utils/admin-format'
definePageMeta({layout:'admin',middleware:'admin'})
const{data,pending,error,refresh,days}=useAdminOverview()
const cards=[{key:'total',label:'Всего заявок',caption:'За всё время',icon:Inbox,filter:''},{key:'new',label:'Новые',caption:'Ожидают первого ответа',icon:Sparkles,filter:'new'},{key:'inDiscussion',label:'В обсуждении',caption:'Работа над задачей',icon:MessagesSquare,filter:'in_discussion'},{key:'accepted',label:'Согласованы',caption:'Договорились о проекте',icon:CheckCheck,filter:'accepted'}]as const
const maximum=computed(()=>Math.max(1,...(data.value?.trend.map(d=>d.count)||[])))
const count=computed(()=>data.value?.trend.reduce((n,d)=>n+d.count,0)||0)
const failed=computed(()=>data.value?.notifications.find(n=>n.status==='failed')?.count||0)
watch(days,()=>refresh())
onMounted(()=>refresh())
</script>
<template>
<section>
<AdminPageHeader title="Обзор" description="Всё необходимое для работы с обращениями."><template #actions><Button variant="outline" size="sm" :disabled="pending" @click="refresh"><RefreshCw :size="14" :class="{'animate-spin':pending}" />Обновить</Button></template></AdminPageHeader><AdminState :pending="pending" :error="error" :has-data="!!data" @retry="refresh">
<template v-if="data">
  <div class="admin-grid admin-stats"><NuxtLink v-for="card in cards" :key="card.key" :to="card.filter?{path:'/admin/leads',query:{status:card.filter}}:'/admin/leads'" class="admin-card admin-stat" :data-accent="card.key==='new'"><span class="admin-stat-label">{{ card.label }}</span><component :is="card.icon" class="admin-stat-icon" :size="17" /><strong class="admin-stat-value">{{ adminNumber(data.stats[card.key]) }}</strong><span class="admin-stat-caption">{{ card.caption }}</span></NuxtLink></div>
  <div class="admin-grid admin-dashboard-middle">
<article class="admin-card"><header class="admin-card-heading"><div><h2>Динамика заявок</h2><p>{{ adminNumber(count) }} за выбранный период</p></div><NativeSelect v-model="days" aria-label="Период графика" :disabled="pending" class="!w-auto"><option :value="7">7 дней</option><option :value="30">30 дней</option><option :value="90">90 дней</option></NativeSelect></header><div class="admin-chart" :data-period="days" aria-label="Число заявок по дням"><TooltipRoot v-for="day in data.trend" :key="day.date"><TooltipTrigger as-child><button class="admin-chart-column" :aria-label="`${day.date}: ${day.count}`"><span :style="{height:day.count?`${Math.max(3,day.count/maximum*100)}%`:'2px',opacity:day.count?'.85':'.2'}" /></button></TooltipTrigger><TooltipPortal to="#admin-portals"><TooltipContent class="admin-tooltip" :side-offset="6">{{ adminDate(day.date+'T12:00:00Z',false) }} · {{ day.count }} заявок</TooltipContent></TooltipPortal></TooltipRoot></div><div class="admin-chart-axis"><span>{{ data.trend[0]?.date }}</span><span>{{ data.trend.at(-1)?.date }}</span></div><p class="admin-chart-description">Календарные дни · Москва (UTC+3). Дни без заявок включены.</p><details class="admin-chart-data"><summary>Данные графика</summary><p v-for="day in data.trend" :key="day.date">{{ day.date }} — {{ day.count }}</p></details><div class="admin-secondary-stats"><span>За 7 дней<strong>{{ data.stats.week }}</strong></span><span>За 30 дней<strong>{{ data.stats.month }}</strong></span><span>Просмотрено<strong>{{ data.stats.viewed }}</strong></span></div></article>
  <article class="admin-card"><header class="admin-card-heading"><div><h2>Источники обращений</h2><p>За всё время</p></div><ArrowUpRight :size="16" class="admin-muted" /></header><AdminEmptyState v-if="!data.sources.length" title="Источников пока нет" description="Они появятся вместе с первой заявкой." /><div v-for="source in data.sources" :key="source.source" class="admin-source"><div class="admin-source-label"><span>{{ sourceLabels[source.source] }}</span><span>{{ source.count }} · {{ data.stats.total?Math.round(source.count/data.stats.total*100):0 }}%</span></div><div class="admin-progress"><span :style="{width:`${data.stats.total?source.count/data.stats.total*100:0}%`}" /></div></div></article>
</div>
  <div class="admin-grid admin-dashboard-bottom">
<article class="admin-card"><header class="admin-card-heading"><div><h2>Последние заявки</h2><p>Пять последних обращений</p></div><NuxtLink to="/admin/leads" class="admin-link">Все заявки →</NuxtLink></header><AdminEmptyState v-if="!data.latest.length" title="Заявок пока нет" description="Новые обращения с сайта будут здесь." /><div v-else class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Заявка</th><th>Услуга</th><th>Статус</th></tr></thead><tbody><tr v-for="lead in data.latest" :key="lead.id"><td><NuxtLink :to="`/admin/leads/${lead.id}`" class="admin-table-number">{{ lead.number }}</NuxtLink><small class="admin-table-subline">{{ adminDate(lead.createdAt) }}</small></td><td><span class="admin-table-primary">{{ lead.serviceType||'Не выбрана' }}</span><small class="admin-table-subline">{{ sourceLabels[lead.source] }}</small></td><td><AdminStatusBadge :status="lead.status" /></td></tr></tbody></table></div></article>
  <article class="admin-card"><header class="admin-card-heading"><div><h2>Требует внимания</h2><p>Следующие действия</p></div><TriangleAlert :size="16" class="admin-muted" /></header><NuxtLink :to="{path:'/admin/leads',query:{status:'new'}}" class="admin-attention-link"><Inbox :size="16" />Без первого ответа<strong>{{ data.stats.new }}</strong></NuxtLink><NuxtLink to="/admin/privacy?tab=retention" class="admin-attention-link"><Clock3 :size="16" />Срок хранения ≤ 7 дней<strong>{{ data.stats.expiring }}</strong></NuxtLink><NuxtLink to="/admin/settings" class="admin-attention-link"><TriangleAlert :size="16" />Ошибки уведомлений<strong>{{ failed }}</strong></NuxtLink></article>
</div>
</template>
</AdminState>
</section>
</template>

