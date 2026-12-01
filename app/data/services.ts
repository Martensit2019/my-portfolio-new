import type { ServiceIntent } from '~/utils/lead-intent'
import type { WorkStep } from '~/data/site'

export interface ServiceHeroImage {
  src: string; lightSrc?: string;
  srcset?: string; lightSrcset?: string; sizes?: string;
  alt: string; width: number; height: number;
}

export interface ServicePageData {
  intent: ServiceIntent; cta: string; title: string; eyebrow: string; intro: string;
  seoTitle: string; description: string; seoImage: string;
  heroImage: ServiceHeroImage;
  icon: 'website' | 'automation' | 'code'; tags: string[]; heading: string;
  items: { title: string; text: string }[]; outcome: string; note: string;
  projectSlugs: string[]; projectsHeading: string; projectsIntro: string;
  process?: WorkStep[]; processHeading?: string;
  ctaNote?: string; introFact?: string; projectsIntroHeading?: string;
  expertise?: { title: string; intro: string; items: { title: string; text: string }[] };
  aiNote?: { title: string; text: string };
  costFactors?: string[];
}

export const servicePages: Record<string, ServicePageData> = {
  websites: {
    intent: 'websites', cta: 'Обсудить сайт', title: 'Сайт для вашего бизнеса. От структуры до запуска.',
    eyebrow: 'Сайты под ключ',
    heroImage: {
      src: '/images/services/website-launch-unified-dark.webp',
      lightSrc: '/images/services/website-launch-unified-light.webp',
      srcset: '/images/services/website-launch-unified-dark-640.webp 640w, /images/services/website-launch-unified-dark-960.webp 960w, /images/services/website-launch-unified-dark.webp 1536w',
      lightSrcset: '/images/services/website-launch-unified-light-640.webp 640w, /images/services/website-launch-unified-light-960.webp 960w, /images/services/website-launch-unified-light.webp 1536w',
      sizes: '(max-width: 559px) calc(100vw - 40px), (max-width: 959px) 520px, (min-width: 1440px) 650px, 46vw',
      alt: 'От идеи до запуска сайта: структура страниц, дизайн, разработка и готовый сайт для бизнеса',
      width: 1536, height: 1024,
    },
    intro: 'Самостоятельно продумываю структуру, готовлю тексты, разрабатываю интерфейс и реализую сайт. Подключаю формы заявок, необходимые интеграции и помогаю с запуском.',
    seoTitle: 'Разработка сайтов под ключ для бизнеса',
    description: 'Разрабатываю сайты для бизнеса: структура, тексты, интерфейс, формы заявок и запуск. Индивидуальная разработка и предварительная оценка.',
    seoImage: '/projects/galochka.webp', icon: 'website', tags: ['Структура и тексты', 'Разработка', 'Запуск'],
    heading: 'Один проект — готовое решение для бизнеса.',
    items: [
      { title: 'Структура под вашу задачу', text: 'Определю, кому адресован сайт, что важно показать посетителю и как привести его к обращению. Согласуем страницы и разделы до разработки.' },
      { title: 'Тексты о вашем предложении', text: 'На основе информации о бизнесе подготовлю тексты: услуги, преимущества, ответы на вопросы и призывы к действию. Факты и формулировки согласуем с вами.' },
      { title: 'Разработка интерфейса', text: 'Разработаю страницы в согласованном визуальном направлении: сетка, типографика, понятная навигация и состояния элементов.' },
      { title: 'Адаптивная реализация', text: 'Клиент сможет пользоваться сайтом на компьютере, планшете и телефоне. Проверю читаемость, меню, формы и основные действия на разных экранах.' },
      { title: 'Формы и приём заявок', text: 'Подключу отправку обращений в Telegram, на почту, в Битрикс24 или другую CRM. Сценарий интеграции согласуем заранее и проверим доставку.' },
            { title: 'Подготовка и запуск', text: 'Настрою метаданные страниц, помогу подключить домен, хостинг и HTTPS. Проверю основные сценарии, передам исходники и объясню, как работать с результатом.' },
    ],
    outcome: 'Готовый сайт: согласованные структура и тексты, адаптивный интерфейс, формы обращений и запуск.',
    note: 'Стоимость и сроки определим по объёму. Аккаунты домена и хостинга остаются вашими. Сложные функции и дальнейшую поддержку согласуем отдельно.',
    costFactors: ['Количество страниц', 'Сложность интерфейса', 'Функциональность', 'Подготовка материалов', 'Интеграции', 'Дополнительные требования'],
    projectSlugs: ['galochka', 'emilia'], projectsHeading: 'От задачи бизнеса — к готовому сайту.',
    projectsIntro: 'Реальные работы, в которых я самостоятельно разработал структуру, тексты и сайт. В кейсах — задача, структура, техническая реализация и готовый результат.',
  },
  automation: {
    intent: 'telegram', cta: 'Обсудить Telegram-бота', title: 'Разрабатываю Telegram-ботов с административными панелями',
    eyebrow: 'Telegram-боты и автоматизация', introFact: 'Разработка Telegram-ботов с 2025 года',
    heroImage: {
      src: '/images/services/telegram-integrations-dark.webp',
      lightSrc: '/images/services/telegram-integrations-light.webp',
      srcset: '/images/services/telegram-integrations-dark-640.webp 640w, /images/services/telegram-integrations-dark-960.webp 960w, /images/services/telegram-integrations-dark.webp 1536w',
      lightSrcset: '/images/services/telegram-integrations-light-640.webp 640w, /images/services/telegram-integrations-light-960.webp 960w, /images/services/telegram-integrations-light.webp 1536w',
      sizes: '(max-width: 559px) calc(100vw - 40px), (max-width: 959px) 520px, (min-width: 1440px) 650px, 46vw',
      alt: 'Бот связывает ваши сервисы: заявка из Telegram поступает в админ-панель, CRM, таблицы и уведомления через API',
      width: 1536, height: 1024,
    },
    intro: 'Создаю Telegram-ботов под задачи бизнеса: продумываю пользовательские сценарии, разрабатываю функциональность, интерфейсы администрирования и необходимые интеграции. Помогаю автоматизировать повторяющиеся действия и упростить взаимодействие с пользователями и внутренними сервисами.',
    seoTitle: 'Разработка Telegram-ботов с админ-панелью',
    description: 'Разработка Telegram-ботов с административными панелями, интеграциями и автоматизацией процессов для бизнеса.',
    seoImage: '/og-image.png', icon: 'automation', tags: ['Telegram-боты', 'Админ-панели', 'Интеграции'],
    heading: 'Функциональность под вашу задачу.',
    items: [
      { title: 'Telegram-боты', text: 'Пользовательские сценарии, меню, команды, последовательные действия и получение информации. Состав функций согласуем под конкретную задачу.' },
      { title: 'Административные панели', text: 'Интерфейсы управления ботом и предусмотренной функциональностью системы. Определим, какие действия необходимо вынести в панель.' },
      { title: 'Интеграции с сервисами', text: 'Подключение API и обмен данными между ботом и другими сервисами при наличии технической возможности и необходимой документации.' },
      { title: 'Работа с обращениями', text: 'Сбор информации, организация уведомлений и передача обращений по согласованному сценарию.' },
      { title: 'Автоматизация действий', text: 'Сценарии для повторяющихся ручных операций. Сначала разбираем процесс и определяем проверяемый результат.' },
    ],
    outcome: 'Управлять ботом без постоянного изменения кода',
    note: 'Для задач, где это необходимо, разрабатываю административную панель. Она позволяет работать с предусмотренными функциями бота через отдельный интерфейс. Возможности панели определяются на этапе проектирования.',
    processHeading: 'От сценария — к работающему боту.',
    process: [
      { label: 'Задача', icon: 'chat', title: 'Разбираем процесс', result: 'Пользователи, действия и ожидаемый результат.' },
      { label: 'Проектирование', icon: 'layers', title: 'Определяем сценарий', result: 'Функции бота, панель управления и необходимые интеграции.' },
      { label: 'Условия', icon: 'agreement', title: 'Фиксируем объём', result: 'Состав работ, стоимость и сроки до начала разработки.' },
      { label: 'Разработка', icon: 'code', title: 'Разрабатываю и проверяю', result: 'Бот, согласованная панель и проверка сценариев.' },
      { label: 'Передача', icon: 'check', title: 'Передаю результат', result: 'Проверка, исходники и пояснения по работе системы.' },
    ],
    projectSlugs: ['turbohub', 'kep'], projectsHeading: 'Отдельный тип работ: сайты с CRM-формами.',
    projectsIntro: 'В этих проектах я разработал лендинги и подключил штатные формы Битрикс24. Здесь показаны сайты и CRM-интеграции; TurboHUB и КЭП — программные продукты, а не разработанные мной Telegram-боты.',
  },
}

export const agenciesPage: ServicePageData = {
  intent: 'frontend', cta: 'Оценить задачу', title: 'Frontend-разработчик на Vue 3 и TypeScript для ваших проектов',
  eyebrow: 'Frontend-разработка с 2020 года',
  heroImage: {
    src: '/images/services/frontend-integration-dark.webp',
    lightSrc: '/images/services/frontend-integration-light.webp',
    srcset: '/images/services/frontend-integration-dark-640.webp 640w, /images/services/frontend-integration-dark-960.webp 960w, /images/services/frontend-integration-dark.webp 1536w',
    lightSrcset: '/images/services/frontend-integration-light-640.webp 640w, /images/services/frontend-integration-light-960.webp 960w, /images/services/frontend-integration-light.webp 1536w',
    sizes: '(max-width: 559px) calc(100vw - 40px), (max-width: 959px) 520px, (min-width: 1440px) 650px, 46vw',
    alt: 'Подключаюсь к вашему проекту: код на Vue 3 и TypeScript, интеграция REST API, адаптивный интерфейс, проверка и передача кода',
    width: 1536, height: 1024,
  },
  intro: 'Подключаюсь к проектам веб-студий и дизайнеров. Разрабатываю интерфейсы на Vue 3 с Composition API и TypeScript, реализую адаптивную вёрстку, интерактивные компоненты и дорабатываю существующие приложения. Могу подключиться к отдельной задаче или взять frontend-часть проекта.',
  ctaNote: 'Пришлите макет или описание задачи — обсудим требования, реализацию и предварительную стоимость.',
  seoTitle: 'Frontend-разработчик Vue 3 и TypeScript',
  description: 'Frontend-разработка для веб-студий и дизайнеров. Vue 3, Composition API, TypeScript и JavaScript. Интерфейсы, компоненты и доработка проектов.',
  seoImage: '/projects/rpabot.webp', icon: 'code', tags: ['Vue 3', 'Composition API', 'TypeScript', 'JavaScript'],
  expertise: {
    title: 'Технологии, с которыми работаю',
    intro: 'С 2020 года занимаюсь frontend-разработкой. Основной стек — Vue 3, Composition API и TypeScript. Для создания интерфейсов использую современные подходы к стилизации, компонентные решения и интеграции с API.',
    items: [
      { title: 'Vue 3 / Composition API', text: 'Компонентные интерфейсы, реактивность, организация логики компонентов и развитие существующих Vue-приложений.' },
      { title: 'TypeScript / JavaScript', text: 'Разработка логики интерфейсов, работа с данными, пользовательскими событиями и асинхронными операциями.' },
      { title: 'HTML / CSS / SCSS', text: 'Семантическая разметка, адаптивная вёрстка, стилизация с SCSS, Flexbox, Grid и точная реализация интерфейсов по макетам.' },
      { title: 'Tailwind CSS', text: 'Адаптивная стилизация интерфейсов, utility-first подход и создание переиспользуемых UI-компонентов.' },
      { title: 'shadcn-vue', text: 'Использование и настройка готовых UI-компонентов для Vue-приложений, адаптация под дизайн-систему проекта.' },
      { title: 'Интеграция интерфейсов', text: 'Работа с REST API, формами, серверными данными и внешними сервисами в рамках задач проекта.' },
    ],
  },
  heading: 'Какие задачи беру.',
  items: [
    { title: 'Разработка на Vue 3', text: 'Создание интерфейсов, страниц и компонентов с использованием Composition API и TypeScript.' },
    { title: 'Реализация по Figma', text: 'Адаптивная реализация макетов с учётом типографики, сетки и состояний интерфейса.' },
    { title: 'Интерактивные интерфейсы', text: 'Формы, таблицы, фильтры, модальные окна и пользовательские сценарии в рамках конкретной задачи.' },
    { title: 'Работа с API', text: 'Интеграция frontend с существующими сервисами и серверными API при наличии необходимой документации.' },
    { title: 'Доработка проектов', text: 'Изучение реализации, исправление ошибок, изменение компонентов и расширение функциональности.' },
    { title: 'Интерфейсы администрирования', text: 'Разработка UI административных панелей, форм, разделов управления и отображения данных. Состав интерфейсов определяем по требованиям.' },
  ],
  outcome: 'Разработчик, который понимает задачу целиком',
  note: 'Самостоятельно создаю сайты и понимаю задачи бизнеса и пользователей. Работаю по макетам и требованиям, общаюсь напрямую, согласую объём и сроки до старта. Передаю исходный код и проверенную реализацию в согласованном формате.',
  aiNote: { title: 'Использую современные инструменты разработки', text: 'С 2025 года активно использую ИИ-инструменты в работе. Они дополняют мой опыт и помогают решать практические задачи. За архитектуру, корректность кода и результат отвечаю лично.' },
  processHeading: 'От макета и требований — к передаче кода.',
  process: [
    { label: 'Материалы', icon: 'layers', title: 'Изучаю задачу', result: 'Макет, стек, ограничения и необходимые состояния.' },
    { label: 'Требования', icon: 'agreement', title: 'Согласуем условия', result: 'Объём, критерии приёмки, стоимость и сроки.' },
    { label: 'Разработка', icon: 'code', title: 'Реализую интерфейс', result: 'Адаптивные страницы и согласованная интерактивность.' },
    { label: 'Проверка', icon: 'responsive', title: 'Сверяем результат', result: 'Проверка по макету и требованиям, согласованные правки.' },
    { label: 'Передача', icon: 'check', title: 'Передаю код', result: 'Исходники и пояснения для дальнейшей работы.' },
  ],
  projectSlugs: ['sudoku', 'rpabot', 'alpek'], projectsHeading: 'Реализация интерфейсов в реальных проектах.',
  projectsIntroHeading: 'Не только вёрстка по макетам',
  projectsIntro: 'Помимо сайтов под ключ, разрабатываю интерактивные приложения на Vue 3 и TypeScript. В собственном проекте Sudoku реализовал алгоритмы генерации, управление игровым состоянием и компонентный интерфейс.',
}
