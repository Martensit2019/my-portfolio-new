import { backendConfig } from '../server/config'
import { TelegramNotificationService, sendFixedTelegram } from '../server/services/telegram'
// Реальная отправка требует явного --real, и не выполняется автоматическими тестами.
try {
  const config = backendConfig()
  if (config.TELEGRAM_NOTIFICATION_MODE === 'real' && !process.argv.includes('--real')) throw new Error('Для ручной реальной проверки передайте --real.')
  if(process.argv.includes('--real')){
    if(config.APP_ENV!=='development')throw new Error('LOCAL_ONLY')
    await sendFixedTelegram(config,fetch,true)
    process.stdout.write('Telegram принял одно диагностическое сообщение: ok=true, message_id присутствует. Получение/прочтение владельцем этим не подтверждено.\n')
  }else process.stdout.write(`Проверка без реальной отправки: ${await new TelegramNotificationService(config).send()}.\n`)
} catch { process.stderr.write('Проверка уведомления не пройдена. Проверьте режим, token и chat ID.\n'); process.exitCode = 1 }
