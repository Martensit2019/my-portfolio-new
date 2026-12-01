import { isMaxProfileUrl } from '../../shared/utils/contact-links'
import { TelegramNotificationService } from '../services/telegram'
export interface Lead { name: string; contact: string; method: 'telegram' | 'email' | 'phone' | 'max'; projectType: string; message: string; consent: true }
export class LeadError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) { super(message) }
}
function clean(value: unknown, max: number) {
  if (typeof value !== 'string') return ''
  // eslint-disable-next-line no-control-regex -- Remove control characters from submitted text.
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max)
}
export function validateLead(body: unknown): Lead {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LeadError(400, 'Проверьте данные формы.')
  const input = body as Record<string, unknown>
  if (input.website) throw new LeadError(422, 'Не удалось проверить форму. Напишите напрямую в Telegram.')
  const fields: Record<string, string> = {}
  const name = clean(input.name, 81)
  const contact = clean(input.contact, 151)
  const method = input.method
  if ((name.length > 0 && name.length < 2) || name.length > 80) fields.name = 'Укажите имя от 2 до 80 символов или оставьте поле пустым.'
  if (contact.length < 3 || contact.length > 150) fields.contact = 'Укажите контакт для связи, до 150 символов.'
  if (!['telegram', 'email', 'phone', 'max'].includes(String(method))) fields.contact = 'Выберите способ связи.'
  if (method === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) fields.contact = 'Проверьте адрес электронной почты.'
  if (method === 'phone' && (!/^\+?[\d\s()-]{7,25}$/.test(contact) || contact.replace(/\D/g, '').length < 7)) fields.contact = 'Проверьте номер телефона.'
  if (method === 'telegram' && !/^(?:@?[a-zA-Z][a-zA-Z0-9_]{4,31}|https:\/\/t\.me\/[a-zA-Z][a-zA-Z0-9_]{4,31})$/.test(contact)) fields.contact = 'Укажите корректный @username или ссылку t.me/username.'
  if (method === 'max' && !isMaxProfileUrl(contact)) fields.contact = 'Укажите ссылку на ваш профиль MAX: https://max.ru/u/…'
  if (input.consent !== true) fields.consent = 'Необходимо согласие на обработку данных.'
  if (typeof input.message === 'string' && input.message.length > 2000) fields.message = 'Описание задачи должно быть не длиннее 2000 символов.'
  if (typeof input.projectType === 'string' && input.projectType.length > 80) fields.projectType = 'Слишком длинное название проекта.'
  if (Object.keys(fields).length) throw new LeadError(422, 'Проверьте отмеченные поля.', fields)
  return { name, contact, method: method as Lead['method'], consent: true, projectType: clean(input.projectType, 80), message: clean(input.message, 2000) }
}
export interface TelegramConfig { token: string; chatId: string }
export async function deliverLead(lead: Lead, config: TelegramConfig, transport: typeof fetch = fetch) {
  if (!config.token || !config.chatId) throw new LeadError(503, 'Форма пока не подключена. Напишите мне в Telegram — ссылка ниже. Введённые данные сохранены в форме.')
  // Совместимость внутреннего helper: персональные данные больше не используются для уведомления.
  void lead
  try {
    await new TelegramNotificationService({ TELEGRAM_NOTIFICATION_MODE: 'real', TELEGRAM_BOT_TOKEN: config.token, TELEGRAM_ADMIN_CHAT_ID: config.chatId, ADMIN_BASE_URL: '' }, transport).send()
  } catch {
    // Never log the upstream error: its URL contains a bot token.
    throw new LeadError(502, 'Не удалось отправить служебное уведомление.')
  }
}
