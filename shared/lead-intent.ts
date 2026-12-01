export const leadTypes = ['Сайт под ключ', 'Frontend / Vue 3', 'Telegram-бот с админкой', 'Автоматизация', 'Доработка сайта', 'Другая задача'] as const
export const serviceIntents = { websites: 'Сайт под ключ', frontend: 'Frontend / Vue 3', telegram: 'Telegram-бот с админкой', automation: 'Автоматизация' } as const
export type ServiceIntent = keyof typeof serviceIntents
export function projectTypeForService(value: unknown): string {
  return typeof value === 'string' && Object.hasOwn(serviceIntents, value) ? serviceIntents[value as ServiceIntent] : ''
}
export function contactLink(service: ServiceIntent): string { return `/contacts?service=${service}#brief` }

export function projectCta(type: string): string {
  if (type === serviceIntents.websites) return 'Обсудить сайт'
  if (type === serviceIntents.frontend) return 'Оценить задачу'
  if (type === serviceIntents.telegram) return 'Обсудить бота'
  if (type === serviceIntents.automation) return 'Обсудить автоматизацию'
  return 'Обсудить проект'
}
