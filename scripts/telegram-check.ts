import { backendConfig } from '../server/config'
import { TelegramBotApi, TelegramError, validPrivateChatId } from '../server/services/telegram-api'
try {
  const config=backendConfig()
  if(config.TELEGRAM_BOT_TOKEN&&Object.entries(process.env).some(([key,value])=>key.startsWith('NUXT_PUBLIC_')&&value?.includes(config.TELEGRAM_BOT_TOKEN)))throw new TelegramError('CONFIGURATION',false)
  if(!validPrivateChatId(config.TELEGRAM_ADMIN_CHAT_ID))throw new TelegramError('CONFIGURATION',false)
  const api=new TelegramBotApi(config.TELEGRAM_BOT_TOKEN),bot=await api.identity();await api.noWebhook()
  process.stdout.write(JSON.stringify({getMe:true,botUsername:bot.username,recipientConfigured:true,privateChatIdFormat:true,mode:config.TELEGRAM_NOTIFICATION_MODE,inlineDisabled:!bot.supports_inline_queries,businessDisabled:!bot.can_connect_to_business,groupsDisabled:bot.can_join_groups===false,messageSent:false})+'\n')
}catch(error){process.stderr.write(`Telegram check не пройден: ${error instanceof TelegramError?error.code:'CONFIGURATION'}. Секреты скрыты.\n`);process.exitCode=1}
