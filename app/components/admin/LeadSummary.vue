<script setup lang="ts">
import{Copy,ExternalLink,Mail,Phone,Send,MessageSquare}from'@lucide/vue'
import{Button}from'~/components/ui/button'
import type{LeadDetail}from'#shared/types/api'
import{sourceLabels,methodLabels}from'#shared/types/admin'
import{safeContactHref,adminDate}from'#shared/utils/admin-format'
const props=defineProps<{lead:LeadDetail}>(),{notify}=useAdminFeedback()
const href=computed(()=>props.lead.processingBlocked?'':safeContactHref(props.lead.preferredContactMethod,props.lead.contact))
const icons={email:Mail,phone:Phone,telegram:Send,max:MessageSquare}
async function copy(){try{await navigator.clipboard.writeText(props.lead.contact);notify('Контакт скопирован.')}catch{notify('Выделите контакт и скопируйте вручную.','error')}}
</script>
<template><div class="admin-quick-stack"><div><dl class="admin-definition-grid"><div><dt>Имя</dt><dd>{{ lead.name||'Не указано' }}</dd></div><div><dt>Услуга</dt><dd>{{ lead.serviceType||'Не выбрана' }}</dd></div><div><dt>Источник</dt><dd>{{ sourceLabels[lead.source] }}</dd></div><div><dt>Создана · Москва</dt><dd>{{ adminDate(lead.createdAt) }}</dd></div></dl><div v-if="!lead.processingBlocked" class="admin-contact-box"><component :is="icons[lead.preferredContactMethod]" :size="17" class="admin-muted" /><span><small>{{ methodLabels[lead.preferredContactMethod] }}</small><br>{{ lead.contact }}</span><div class="admin-actions"><Button v-if="href" as="a" :href="href" rel="noreferrer noopener" variant="outline" size="sm"><ExternalLink :size="13" />Связаться</Button><button class="admin-icon-button" aria-label="Копировать контакт" @click="copy"><Copy :size="16" /></button></div></div></div><div><h3>Описание задачи</h3><p class="admin-prewrap">{{ lead.message||'Описание не указано.' }}</p></div><div v-if="lead.quiz"><h3>Ответы квиза</h3><dl><div v-for="(question,i) in lead.quiz.questions" :key="i" class="admin-quiz-item"><dt>{{ question.title }}</dt><dd>{{ question.answer }}</dd></div></dl><p v-if="lead.quiz.recommendation" class="admin-inline-note mt-5">{{ lead.quiz.recommendation }}</p></div></div></template>
