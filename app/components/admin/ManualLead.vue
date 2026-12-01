<script setup lang="ts">
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { NativeSelect } from '~/components/ui/native-select'
import { Button } from '~/components/ui/button'
import { leadTypes } from '#shared/lead-intent'
import { sourceLabels, methodLabels } from '#shared/types/admin'
import {manualLeadSchema}from'#shared/schemas/admin'
const emit = defineEmits<{ saved: [] }>()
const { request, message,session } = useAdminApi()
const generation=useState('admin-auth-generation',()=>0)
const initial=()=>({ name: '', method: 'email', contact: '', projectType: leadTypes[0], message: '', source: 'manual', legalBasis: 'contract', legalEvidence: '' })
const form = useState('admin-sensitive:manual-draft',initial).value
const error = ref(''); const pending = useState('admin-manual-submitting',()=>false)
const fields=ref<Record<string,string>>({})
async function save() {
  if(pending.value)return
  fields.value={};error.value=''
  const valid=manualLeadSchema.safeParse(form)
  if(!valid.success){for(const issue of valid.error.issues)fields.value[String(issue.path[0])]=issue.message;error.value='Проверьте отмеченные поля.';return}
  pending.value = true; error.value = ''
  const epoch=generation.value
  try { await request('/leads', { method: 'POST', body: { ...form } });if(session.value&&generation.value===epoch){Object.assign(form,initial());emit('saved')} }
  catch (err) { error.value = message(err);fields.value=(err as{data?:{data?:{fields?:Record<string,string>}}}).data?.data?.fields||{} }
  finally { pending.value = false }
}
</script>
<template><form class="admin-form" :aria-busy="pending" @submit.prevent="save"><fieldset class="admin-form" :disabled="pending"><label>Имя<Input v-model="form.name" maxlength="80" /></label><label>Способ связи<NativeSelect v-model="form.method" aria-label="Способ связи"><option v-for="(label, key) in methodLabels" :key="key" :value="key">{{ label }}</option></NativeSelect></label><label>Контакт<Input v-model="form.contact" :aria-invalid="!!fields.contact" :aria-describedby="fields.contact?'manual-contact-error':undefined" required maxlength="150" /></label><small v-if="fields.contact" id="manual-contact-error" role="alert">{{ fields.contact }}</small><label>Услуга<NativeSelect v-model="form.projectType" aria-label="Услуга"><option v-for="type in leadTypes" :key="type">{{ type }}</option></NativeSelect></label><label>Источник<NativeSelect v-model="form.source" aria-label="Источник"><option v-for="(label, key) in sourceLabels" :key="key" :value="key">{{ label }}</option></NativeSelect></label><label>Описание<Textarea v-model="form.message" maxlength="2000" /></label><label>Подтверждённое основание<NativeSelect v-model="form.legalBasis" aria-label="Подтверждённое основание"><option value="contract">Договор / действия для заключения договора</option><option value="legal_obligation">Законная обязанность</option></NativeSelect></label><label>Ссылка на основание и источник данных<Textarea v-model="form.legalEvidence" required minlength="10" maxlength="500" /></label><p class="admin-warning">Проверьте применимость основания. Согласие за клиента автоматически не создаётся. Не указывайте паспортные данные.</p><p v-if="error" class="admin-error" role="alert">{{ error }}</p><Button type="submit" :disabled="pending">{{ pending ? 'Сохранение…' : 'Сохранить заявку' }}</Button></fieldset></form></template>




