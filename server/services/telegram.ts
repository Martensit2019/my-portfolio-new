import type { BackendConfig } from '../config'
import { TelegramBotApi, TelegramError, validPrivateChatId } from './telegram-api'
import {type leadSources}from'../../shared/types/admin'
export { TelegramError } from './telegram-api'

export const NOTIFICATION_TEXT = '🔔 Поступила новая заявка.\n\nОткройте личный кабинет для просмотра информации.'
export const DIAGNOSTIC_TEXT = '✅ Служебный бот подключён. Тестовое уведомление.'
export interface LeadNotification {id:string;publicNumber:number;createdAt:Date|string;serviceType:string;source:typeof leadSources[number]}
type TelegramConfig=Pick<BackendConfig,'TELEGRAM_NOTIFICATION_MODE'|'TELEGRAM_BOT_TOKEN'|'TELEGRAM_ADMIN_CHAT_ID'|'ADMIN_BASE_URL'>&Partial<Pick<BackendConfig,'APP_ENV'|'APP_BASE_URL'|'ALLOW_LOCAL_REAL_TELEGRAM'>>
// Keep the internal call signature, but never serialize lead metadata into Telegram.
export function notificationText(lead?: LeadNotification) {
  void lead
  return NOTIFICATION_TEXT
}
export function notificationPayload(chatId: string, adminBaseUrl: string,lead?:LeadNotification,allowLocal=false) {
  const payload: { chat_id: string; text: string; link_preview_options: { is_disabled: true }; reply_markup?: { inline_keyboard: { text: string; url: string }[][] } } = { chat_id: chatId, text: notificationText(lead), link_preview_options: { is_disabled: true } }
  try {
    const url = new URL(adminBaseUrl)
    const local=allowLocal&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&['http:','https:'].includes(url.protocol)
    const publicHttps=url.protocol==='https:'&&url.hostname.includes('.')&&!/^(localhost|127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url.hostname)&&!url.hostname.endsWith('.localhost')&&!url.hostname.endsWith('.local')
    if (!url.username&&!url.password&&(local||publicHttps)) {
      if(local)url.hostname='127.0.0.1'
      payload.reply_markup = { inline_keyboard: [[{ text: 'Открыть заявки', url: url.origin + '/admin/leads' }]] }
    }
  } catch { /* Некорректный или отсутствующий URL — текст без кнопки. */ }
  return payload
}
export class TelegramNotificationService {
  constructor(private config: TelegramConfig, private transport: typeof fetch = fetch) {}
  async send(lead?:LeadNotification): Promise<'sent' | 'disabled'> {
    if (this.config.TELEGRAM_NOTIFICATION_MODE === 'disabled') return 'disabled'
    if (this.config.TELEGRAM_NOTIFICATION_MODE === 'mock') return 'sent'
    await sendFixedTelegram(this.config, this.transport,false,lead)
    return 'sent'
  }
}
export async function sendFixedTelegram(config:Omit<TelegramConfig,'TELEGRAM_NOTIFICATION_MODE'>,transport:typeof fetch=fetch,diagnostic=false,lead?:LeadNotification){
  if(!validPrivateChatId(config.TELEGRAM_ADMIN_CHAT_ID))throw new TelegramError('CONFIGURATION',false)
  const local=config.APP_ENV==='development'&&config.ALLOW_LOCAL_REAL_TELEGRAM===true
  const payload=diagnostic?{chat_id:config.TELEGRAM_ADMIN_CHAT_ID,text:DIAGNOSTIC_TEXT,link_preview_options:{is_disabled:true}}:notificationPayload(config.TELEGRAM_ADMIN_CHAT_ID,config.ADMIN_BASE_URL||(local?config.APP_BASE_URL||'':''),lead,local)
  const message=await new TelegramBotApi(config.TELEGRAM_BOT_TOKEN,transport).request<{message_id:number;chat:{id:number;type:string}}>('sendMessage',payload)
  if(!message||!Number.isSafeInteger(message.message_id)||message.message_id<=0||!message.chat||message.chat.type!=='private'||!Number.isSafeInteger(message.chat.id)||String(message.chat.id)!==config.TELEGRAM_ADMIN_CHAT_ID)throw new TelegramError('UPSTREAM')
  return {accepted:true as const,messageIdPresent:true as const}
}
