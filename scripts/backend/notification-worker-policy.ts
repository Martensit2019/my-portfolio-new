import type { BackendConfig } from '../../server/config'
import { validBotToken, validPrivateChatId } from '../../server/services/telegram-api'

const loopback = (hostname: string) => ['127.0.0.1', 'localhost', '[::1]'].includes(hostname)
export function localRealDaemon(config: BackendConfig, once: boolean, taskId?: string) {
  if (config.TELEGRAM_NOTIFICATION_MODE !== 'real' || config.APP_ENV === 'production') return false
  if (config.APP_ENV === 'test') throw new Error('Настоящий Telegram-worker запрещён в тестовом окружении.')
  if (once && taskId) return false
  if (!config.ALLOW_LOCAL_REAL_TELEGRAM || once || taskId) throw new Error('Локальный real-worker требует --once и --task-id=UUID либо явное ALLOW_LOCAL_REAL_TELEGRAM=true для постоянного worker.')
  let valid = false
  try {
    const database = new URL(config.DATABASE_URL), app = new URL(config.APP_BASE_URL)
    valid = ['postgres:', 'postgresql:'].includes(database.protocol) && loopback(database.hostname) && database.pathname === '/portfolio_dev' && decodeURIComponent(database.username) === 'portfolio_app' && loopback(app.hostname) && ['http:', 'https:'].includes(app.protocol)
  } catch { /* Do not include connection details in the error. */ }
  if (!valid || !validBotToken(config.TELEGRAM_BOT_TOKEN) || !validPrivateChatId(config.TELEGRAM_ADMIN_CHAT_ID)) throw new Error('Локальный real-worker разрешён только для loopback portfolio_dev/portfolio_app с настроенным private-получателем.')
  return true
}
