import { password, confirm } from '@inquirer/prompts'
import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { readLocalEnv, updateEnvText, writeLocalEnv, writePrivateLocalFile } from './backend/local-env'
import { TelegramBotApi, TelegramError, validBotToken, validPrivateChatId } from '../server/services/telegram-api'
import { RecipientChallenge, type BindingUpdate } from './backend/telegram-binding'
try {
  const {values:initial}=await readLocalEnv()
  if(initial.APP_ENV!=='development')throw new Error('LOCAL_ONLY')
  if(spawnSync('git',['check-ignore','--quiet','.env'],{stdio:'ignore',windowsHide:true}).status!==0)throw new Error('ENV_NOT_IGNORED')
  if(initial.TELEGRAM_ADMIN_CHAT_ID&&validPrivateChatId(initial.TELEGRAM_ADMIN_CHAT_ID)&&!process.argv.includes('--rebind'))throw new Error('ALREADY_BOUND_USE_REBIND')
  const token=process.argv.includes('--new-token')||!initial.TELEGRAM_BOT_TOKEN?await password({message:'Токен отдельного служебного бота (скрытый ввод):',mask:'*'}):initial.TELEGRAM_BOT_TOKEN
  if(!validBotToken(token))throw new TelegramError('CONFIGURATION',false)
  const api=new TelegramBotApi(token),bot=await api.identity();await api.noWebhook()
  const expected=process.argv.find(value=>value.startsWith('--bot='))?.slice(6).replace(/^@/,'')
  if(expected&&bot.username.toLowerCase()!==expected.toLowerCase())throw new Error('BOT_MISMATCH')
  process.stdout.write(`Проверен бот @${bot.username}. Токен скрыт.\n`)
  if(bot.supports_inline_queries||bot.can_connect_to_business)throw new Error('DISABLE_INLINE_AND_BUSINESS')
  if(!await confirm({message:'Это отдельный служебный бот, и код будет отправлен именно из профессионального аккаунта?',default:false}))throw new Error('CANCELLED')
  if(bot.can_join_groups)process.stdout.write('Рекомендуется отключить добавление в группы: BotFather → /setjoingroups → Disable.\n')
  const {content:before}=await readLocalEnv()
  await writeLocalEnv(updateEnvText(before,{TELEGRAM_BOT_TOKEN:token,TELEGRAM_ADMIN_CHAT_ID:'',TELEGRAM_NOTIFICATION_MODE:'mock'}))
  const challenge=new RecipientChallenge()
  process.stdout.write(`Откройте @${bot.username} из профессионального аккаунта, нажмите Start и отправьте ровно этот одноразовый код (срок 5 минут):\n${challenge.code}\n`)
  let offset:number|undefined,chatId:string|undefined
  while(Date.now()<challenge.expiresAt&&!chatId){
    const updates=await api.request<BindingUpdate[]>('getUpdates',{...(offset===undefined?{}:{offset}),timeout:10,limit:100,allowed_updates:['message']},15000)
    if(!Array.isArray(updates)||updates.some(u=>!u||!Number.isSafeInteger(u.update_id)))throw new TelegramError('UPSTREAM')
    chatId=challenge.consume(updates)
    if(updates.length)offset=Math.max(...updates.map(u=>u.update_id))+1
    if(!chatId)await delay(500)
  }
  if(!chatId)throw new Error('BINDING_EXPIRED')
  const {content}=await readLocalEnv()
  await writeLocalEnv(updateEnvText(content,{TELEGRAM_BOT_TOKEN:token,TELEGRAM_ADMIN_CHAT_ID:chatId,TELEGRAM_NOTIFICATION_MODE:'mock'}))
  await writePrivateLocalFile('.data/telegram-binding.json',JSON.stringify({boundAt:new Date().toISOString(),botUsername:bot.username,privateChatConfirmed:true,professionalAccountConfirmedByOwner:true,method:'single-use-private-challenge',mode:'mock'}))
  process.stdout.write('Профессиональный private chat привязан. Chat ID скрыт. .env защищён, режим mock сохранён. Polling завершён.\n')
} catch(error){
  const code=error instanceof TelegramError?error.code:error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'SETUP_FAILED'
  process.stderr.write(`Telegram setup не завершён: ${code}. Токен, updates и Chat ID скрыты.\n`);process.exitCode=1
}
