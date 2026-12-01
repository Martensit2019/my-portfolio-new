<script setup lang="ts">
import{Input}from'~/components/ui/input'
import{Button}from'~/components/ui/button'
import{Eye,EyeOff,LockKeyhole,ArrowLeft,LoaderCircle}from'@lucide/vue'
import type{AdminSession}from'#shared/types/api'
import{safeAdminReturn}from'#shared/utils/admin-return'
import{loginSchema}from'#shared/schemas/admin'
definePageMeta({layout:'admin'})
const{request,session}=useAdminApi()
const route=useRoute()
const login=ref(''),password=ref(''),error=ref(''),pending=ref(false),show=ref(false)
type LoginField='login'|'password'
const fields=reactive<Partial<Record<LoginField,string>>>({})
const credentialsInvalid=ref(false)
const feedback=ref<HTMLElement>()
for(const field of ['login','password'] as const){
  watch(field==='login'?login:password,value=>{
    if(pending.value)return
    error.value='';credentialsInvalid.value=false
    if(fields[field]){
      const result=loginSchema.shape[field].safeParse(value)
      if(result.success)delete fields[field]
      else fields[field]=result.error.issues[0]?.message
    }
  },{flush:'sync'})
}
async function focusError(){
  await nextTick()
  const field=fields.login?'login':fields.password?'password':credentialsInvalid.value?'password':null
  if(field)document.getElementById(`admin-${field}`)?.focus()
  else feedback.value?.focus()
}
async function submit(){
  if(pending.value)return
  error.value='';credentialsInvalid.value=false;delete fields.login;delete fields.password
  const validation=loginSchema.safeParse({login:login.value,password:password.value})
  if(!validation.success){
    for(const issue of validation.error.issues){const field=issue.path[0];if(field==='login'||field==='password')fields[field]||=issue.message}
    await focusError();return
  }
  pending.value=true
  try{
    session.value=await request<AdminSession>('/auth/login',{method:'POST',body:validation.data})
    password.value='';await navigateTo(safeAdminReturn(route.query.next))
  }catch(e:unknown){
    const failure=e as {status?:number;statusCode?:number;response?:{status?:number};data?:{data?:{code?:string;fields?:Record<string,unknown>}}}
    const status=failure?.response?.status??failure?.statusCode??failure?.status
    const detail=failure?.data?.data
    password.value=''
    if(status===429){error.value='Слишком много попыток входа. Подождите немного и попробуйте снова.'}
    else if(status===401||detail?.code==='INVALID_CREDENTIALS'){
      credentialsInvalid.value=true;error.value='Неверный логин или пароль. Проверьте данные и попробуйте снова.'
    }else if(status===400||status===422){
      if(detail?.fields&&Object.hasOwn(detail.fields,'login'))fields.login='Проверьте логин: от 3 до 120 символов'
      if(detail?.fields&&Object.hasOwn(detail.fields,'password'))fields.password='Введите пароль длиной не более 256 символов'
      if(!fields.login&&!fields.password)error.value='Не удалось проверить данные входа. Обновите страницу и попробуйте снова.'
    }else if(status===403){error.value='Не удалось проверить безопасность входа. Обновите страницу и попробуйте снова.'}
    else{error.value='Не удалось войти в кабинет: сервер недоступен или соединение прервалось. Попробуйте позже.'}
  }finally{pending.value=false}
  if(error.value||fields.login||fields.password)await focusError()
}
</script>
<template><section class="admin-login"><div class="admin-login-brand"><span class="admin-brand-mark">a.</span>Portfolio<span class="admin-muted text-xs font-normal">/ workspace</span></div><div class="admin-card"><h1>С возвращением</h1><p class="admin-login-description">Войдите, чтобы продолжить работу с заявками.</p><form class="admin-form" novalidate :aria-busy="pending" @submit.prevent="submit"><div class="admin-login-field"><label for="admin-login">Логин<Input id="admin-login" v-model="login" autocomplete="username" required maxlength="120" :disabled="pending" :aria-invalid="!!fields.login||credentialsInvalid" :aria-describedby="fields.login?'admin-login-error':credentialsInvalid?'admin-login-feedback':undefined" /></label><span v-if="fields.login" id="admin-login-error" class="admin-login-field-error" role="alert">{{ fields.login }}</span></div><div class="admin-login-field"><label for="admin-password">Пароль<span class="admin-password-field"><Input id="admin-password" v-model="password" :type="show?'text':'password'" autocomplete="current-password" required maxlength="256" :disabled="pending" :aria-invalid="!!fields.password||credentialsInvalid" :aria-describedby="fields.password?'admin-password-error':credentialsInvalid?'admin-login-feedback':undefined" /><button type="button" class="admin-icon-button" :aria-label="show?'Скрыть пароль':'Показать пароль'" :aria-pressed="show" :disabled="pending" @click="show=!show"><component :is="show?EyeOff:Eye" :size="16" /></button></span></label><span v-if="fields.password" id="admin-password-error" class="admin-login-field-error" role="alert">{{ fields.password }}</span></div><p v-if="error" id="admin-login-feedback" ref="feedback" class="admin-error" role="alert" tabindex="-1">{{ error }}</p><Button class="admin-login-submit" type="submit" :disabled="pending"><LoaderCircle v-if="pending" class="animate-spin" :size="15" />{{ pending?'Вход…':'Войти в кабинет' }}</Button></form><p class="admin-login-lock"><LockKeyhole :size="12" />Доступ только для администратора</p></div><div class="admin-login-footer"><NuxtLink to="/" class="inline-flex items-center gap-1"><ArrowLeft :size="13" />На сайт</NuxtLink><span>Андрей Спичак</span></div></section></template>
