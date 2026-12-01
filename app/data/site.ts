export const TELEGRAM_BUSINESS_LINKS = {
  general: 'https://t.me/m/4R-ClDAvZGEy',
  hero: 'https://t.me/m/8ZxsPZIGYjJi',
  contacts: 'https://t.me/m/5F7XEv2mZmEy',
  footer: 'https://t.me/m/yeiZpxb3YjQy',
  quiz: 'https://t.me/m/YvSp5Y6eNTIy',
  development: 'https://t.me/m/PluJCaAEYzI6',
  bots: 'https://t.me/m/0__JxB63Mzcy',
  studios: 'https://t.me/m/cIt5hN2jM2Uy',
  portfolio: 'https://t.me/m/eOrtdjIVMzVi',
  blog: 'https://t.me/m/0S1eH2WHMDAy',
} as const
export type TelegramSource = keyof typeof TELEGRAM_BUSINESS_LINKS
export const TELEGRAM_PROFILE = {
  username: 'Spichak_dev',
  displayUsername: '@Spichak_dev',
  profileUrl: 'https://t.me/Spichak_dev',
} as const

export function getTelegramBusinessLink(source: TelegramSource = 'general'): string {
  return TELEGRAM_BUSINESS_LINKS[source]
}

export const site = {
  name: 'Андрей Спичак',
  telegram: { ...TELEGRAM_PROFILE, businessLinks: TELEGRAM_BUSINESS_LINKS },
  telegramBot: { enabled: false, url: null as string | null },
  max: { enabled: false, personalUrl: null as string | null },
  email: '777@andreyspichak.ru',
  phone: '+79777221288',
  phoneLabel: '+7 (977) 722-12-88',
  role: 'Сайты, frontend на Vue 3 и Telegram-боты',
  contractNote: 'Работаю по договору.',
}

export const services = [
  { icon: 'website' as const, title: 'Разработка сайтов под ключ', audience: 'Для бизнеса', description: 'Создаю сайты от идеи до запуска. Самостоятельно продумываю структуру, пишу тексты, разрабатываю интерфейс, реализую функциональность и подключаю приём заявок.', tags: ['Структура и тексты', 'Разработка', 'Запуск'], href: '/services/websites', intent: 'websites' as const, cta: 'Обсудить сайт', detailsLabel: 'Что входит в работу', event: 'service_websites_click' as const, additional: false },
  { icon: 'code' as const, title: 'Frontend-разработка на Vue 3', audience: 'Для студий', description: 'С 2020 года работаю frontend-разработчиком. Vue 3, Composition API, TypeScript и JavaScript. Разрабатываю интерфейсы, реализую макеты и дорабатываю существующие проекты.', tags: ['Vue 3', 'TypeScript', 'Composition API'], href: '/for-agencies', intent: 'frontend' as const, cta: 'Оценить задачу', detailsLabel: 'Технологии и опыт', event: 'service_frontend_click' as const, additional: false },
  { icon: 'automation' as const, title: 'Telegram-боты и автоматизация', audience: 'Дополнительно', description: 'Разрабатываю Telegram-ботов с административными панелями, подключаю интеграции и автоматизирую повторяющиеся процессы. Функциональность подбираю под конкретную задачу.', tags: ['Telegram-боты', 'Админ-панели', 'Интеграции'], href: '/services/automation', intent: 'telegram' as const, cta: 'Обсудить бота', detailsLabel: 'Подробнее об услуге', event: 'service_telegram_click' as const, additional: true },
]

export interface WorkStep { icon: 'chat' | 'layers' | 'agreement' | 'code' | 'launch' | 'responsive' | 'check'; title: string; result: string; label?: string }

export const processSteps = [
  { icon: 'chat', title: 'Обсуждаем задачу', text: 'Разбираемся, кому нужен сайт и какое действие должен совершить посетитель.', result: 'Цель и задачи проекта' },
  { icon: 'layers', title: 'Собираем структуру', text: 'Определяем страницы, содержание и необходимые функции.', result: 'Структура и список функций' },
  { icon: 'agreement', title: 'Фиксируем условия', text: 'Фиксируем в договоре объём работ, стоимость и сроки до начала разработки.', result: 'Договор: объём, стоимость и сроки' },
  { icon: 'code', title: 'Разрабатываю и проверяю', text: 'Собираю интерфейс, подключаю формы, проверяю на разных экранах.', result: 'Готовая версия для проверки' },
  { icon: 'launch', title: 'Запускаем сайт', text: 'Подключаем домен и проверяем, что страницы открываются, а заявки доходят.', result: 'Сайт на вашем домене' },
] as const

export const faqs = [
  { q: 'Как узнать стоимость и сроки?', a: 'Они зависят от количества страниц, готовности материалов и интеграций. После знакомства с задачей предложу формат, состав работ и предварительную оценку. Объём, стоимость и сроки фиксируем до начала разработки.' },
  { q: 'Можно обратиться без дизайна и технического задания?', a: 'Да. Для начала достаточно описать бизнес и задачу. Если есть — пришлите примеры и материалы. Вместе определим структуру и визуальное направление. Необходимость отдельной работы дизайнера обсудим заранее.' },
  { q: 'Можно доработать существующий сайт?', a: 'Да. Пришлите ссылку и расскажите, что хотите изменить. После знакомства с платформой и исходниками смогу оценить возможность и объём доработок.' },
  { q: 'Куда будут приходить заявки?', a: 'В Telegram, на электронную почту, в Битрикс24 или другую CRM. Согласуем состав данных и проверим возможность подключения ваших сервисов до начала работы.' },
  { q: 'Как оформляем сотрудничество?', a: 'Работаю по договору. Фиксируем объём работ, стоимость и сроки. Вы общаетесь напрямую со мной — от обсуждения задачи до передачи результата.' },
  { q: 'Поможете с запуском и дальнейшими изменениями?', a: 'Помогу подключить домен, хостинг и HTTPS, проверю основные сценарии. Аккаунты остаются вашими, расходы на размещение согласуем отдельно. Поддержку и изменения после запуска обсуждаем по объёму и условиям.' },
]
