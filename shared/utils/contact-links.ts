/** Only explicit official profile URLs; never derive a profile from a phone or username. */
export function isMaxProfileUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value !== value.trim()) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'max.ru' && !url.port && !url.username && !url.password && !url.search && !url.hash && /^\/u\/[A-Za-z0-9_-]+$/.test(url.pathname)
  } catch { return false }
}
export function isTelegramBotUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/t\.me\/[A-Za-z][A-Za-z0-9_]{1,27}bot$/i.test(value)
}
export function availableContacts(config: { max: { enabled: boolean; personalUrl: string | null }; telegramBot: { enabled: boolean; url: string | null } }) {
  return {
    max: config.max.enabled && isMaxProfileUrl(config.max.personalUrl) ? config.max.personalUrl : null,
    bot: config.telegramBot.enabled && isTelegramBotUrl(config.telegramBot.url) ? config.telegramBot.url : null,
  }
}
