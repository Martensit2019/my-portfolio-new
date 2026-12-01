# Андрей Спичак — сайты для бизнеса

Текущий технический аудит этапа 7: [главный отчёт](docs/FINAL_TECHNICAL_AUDIT_REPORT.md), [SEO](docs/SEO_AUDIT_REPORT.md), [производительность](docs/PERFORMANCE_AUDIT_REPORT.md), [доступность](docs/ACCESSIBILITY_AUDIT_REPORT.md), [безопасность](docs/SECURITY_AUDIT_REPORT.md), [условия запуска](docs/PRODUCTION_READINESS_REPORT.md), [требования VPS](docs/PRODUCTION_INFRASTRUCTURE_REQUIREMENTS.md). Доказательства — в игнорируемом `.data/final-technical-audit/`. Production readiness=false, окончательный домен не выбран. Статус ИП подтверждён владельцем; тестовый immutable consent не заменён неподписанным финальным документом.

Многостраничный сайт на **Nuxt 4.6.4, Vue 3, TypeScript, Nitro**. Серверный рендеринг, собственная CSS-система, локальный Manrope, реальные работы, подтверждённый опыт и технические кейсы. Реализованы 19 страниц: главная, портфолио, 11 кейсов, 2 услуги, страница для студий, контакты, политика и согласие. Для неизвестных адресов — настоящий HTTP 404.

## Запуск

Нужен Node **24.15+** (или 26+). В devDependencies есть локальный Node 24.15: npm-скрипты используют его, не меняя системную установку. При первом `npm install` со старым Node возможно предупреждение engines; на сервере установите поддерживаемую версию.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Открыть [локальный сайт](http://127.0.0.1:3000). Для просмотра без отправки заявки секреты не нужны. Приём по умолчанию выключен. Для сохранения нужны отдельная PostgreSQL-база и явно включённый локальный режим; без них форма не показывает ложного успеха. Telegram для локальной проверки не нужен.

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

`npm start` использует production-сборку из `.output/`. Production Nitro **не читает `.env` автоматически**: передавайте переменные через окружение процесса, systemd или панель хостинга. Для локальной проверки сборки: `npm exec -- node --env-file=.env .output/server/index.mjs`.

## Где менять материалы

- `app/data/site.ts` — имя, прямые контакты, услуги, процесс и FAQ.
- `app/data/projects.ts` — все кейсы и ссылки на сохранённые демо.
- `app/data/services.ts` — содержание страниц услуг.
- `app/assets/css/main.css` — токены, типографика, компоненты и адаптивность.
- `public/projects/` — реальные скриншоты исходных сайтов в WebP.
- `docs/original-home.html`, `docs/legacy-originals/` — сохранённые оригиналы до изменений.
- `docs/project-sources.json` — источники и время съёмки. `docs/legacy-archive.json` — отчёт загрузки архива, включая недоступные в источнике файлы и ложные ссылки из шаблонов JS.

## Заявки, PostgreSQL и мини-админка

На текущем компьютере PostgreSQL уже настроен: portfolio_dev/portfolio_test и три роли созданы, миграции/права применены, development-приём включён, кабинет admin создан. Исторический итог этапа 2: 198 тестов без пропусков/ошибок, полный browser-E2E, typecheck/build/security прошли. Отдельно проверены вход и сохранение/обработка через portfolio_app. Ежедневный запуск: `npm run dev` и во втором терминале `npm run worker:notifications`; только синтетические данные и mock Telegram. Актуальные результаты и оставшаяся проверка backup/restore — в отчёте ниже.

Для текущего компьютера подготовлена [инструкция pgAdmin Query Tool с готовыми SQL-блоками](docs/pgadmin-local-setup.md): используется уже авторизованное административное подключение, пароль postgres не меняется. В `.data/pgadmin/` лежат восемь SQL-файлов; новые credentials уже согласованно записаны в защищённый `.env`, в SQL — только SCRAM verifiers. Подготовка файлов не создаёт базы. После выполнения SQL: диагностика → миграции dev/test → явные права приложения → `npm run db:diagnose:local -- --enable-local` → `npm run admin:create` для выбора логина/пароля кабинета. Альтернатива при известном административном пароле: `npm run db:setup:local` с интерактивным скрытым вводом. Существующие базы и pg_hba.conf не изменяются.

Результаты второго этапа и точные оставшиеся действия: [LOCAL_INTEGRATION_REPORT.md](docs/LOCAL_INTEGRATION_REPORT.md). Порядок настоящих DB/E2E-проверок и ограничения smoke/UI-fixtures: [testing.md](docs/testing.md).

Единый POST /api/v1/leads сохраняет заявку, версионированное согласие, событие и задачу уведомления одной транзакцией PostgreSQL. Старый /api/lead использует тот же строгий контракт. Telegram работает через отдельный worker и получает только фиксированное уведомление без данных клиента. Нет зависимости сохранения от Telegram. Полный CRM сейчас не создаётся.

Все существующие LeadForm / ContactSection и финал квиза подключены к useLeadSubmission: общий Zod-контракт, loading/error/success, сохранение ввода при ошибке, ключ идемпотентности при повторе, очистка после commit. Контакты не записываются в browser storage или URL. В квизе пять веток по пять вопросов; ответы сохраняются структурированно вместе с версией. Числового расчёта цены в существующем квизе нет.

Кабинет: [вход](http://127.0.0.1:3000/admin/login), /admin, /admin/leads, /admin/leads/:id, /admin/privacy, /admin/settings. Серверные сессии, отзыв, CSRF и PostgreSQL rate limits; поиск через POST без ПД в query, статусы/приоритеты, заметки и история, ручной ввод с фактическим основанием, запросы субъектов, ограничение/уничтожение и уведомления. Кабинет исключён из аналитики/SEO/SSR/prerender; серверный API проверяет доступ.

Для полного локального запуска выполните [пошаговую инструкцию Windows без Docker](docs/local-development.md). В ней есть создание новых project-specific ролей/баз существующего PostgreSQL, настройки .env, миграции, права и CLI администратора. Пароли не присылайте в чат. Не перезаписывайте существующую .env: Nuxt Auth Utils мог уже создать в ней session secret.

Основные переменные: DATABASE_URL, MIGRATION_DATABASE_URL (только разовые административные CLI), TEST_DATABASE_URL / TEST_DATABASE_CONFIRM, APP_ENV, APP_BASE_URL, NUXT_SESSION_PASSWORD, DATA_HMAC_SECRET, LEAD_COLLECTION_ENABLED, ALLOW_LOCAL_TEST_LEADS. Telegram: TELEGRAM_NOTIFICATION_MODE=disabled|mock|real, TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID, ADMIN_BASE_URL. Прежние NUXT_TELEGRAM_* / TELEGRAM_CHAT_ID / RATE_LIMIT_SECRET не используются новым backend. Все актуальные настройки — .env.example; секреты только серверные.

```powershell
npm run db:migrate
# Применить scripts/sql/app-permissions.sql владельцем базы по инструкции.
npm run admin:create
npm run dev
# В другом терминале:
npm run worker:notifications
```

Документация:

- [Архитектура](docs/architecture.md), [БД и роли](docs/database.md), [контракты API](docs/api.md).
- [Служебный Telegram](docs/telegram-setup.md), [безопасность](docs/security.md), [персональные данные](docs/personal-data.md).
- [Backup / восстановление](docs/backup-and-restore.md), [будущее развёртывание](docs/deployment.md), [production checklist](docs/production-checklist.md), [будущая CRM](docs/crm-integration.md).
- [Исходный аудит backend](docs/BACKEND_AUDIT.md), [итоговый отчёт и ограничения проверки](docs/BACKEND_REPORT.md).

```powershell
npm test
npm run test:integration
npm run test:e2e
npm run telegram:test
npm run privacy:maintenance
```

Без TEST_DATABASE_URL PostgreSQL-тесты пропущены, а явные integration/E2E команды сообщают о невозможности запуска. Smoke на локальном сервере 3101: npm run test:e2e -- --smoke; он не подтверждает сохранение и вход. Старые браузерные UI-проверки используют только тестовые mock-документ и ответ API, отдельно от настоящего PostgreSQL E2E. Production приём остаётся выключенным до юридической и инфраструктурной готовности.

## SEO и аналитика

На каждой странице свои title, description, canonical и Open Graph. JSON-LD Person на главной, Service на страницах услуг; ложных географических данных и рейтингов нет. `sitemap.xml` формируется сервером из модели кейсов. Окончательный production-домен не выбран. Локальный origin по умолчанию — `http://127.0.0.1:3000`; NUXT_PUBLIC_SITE_URL задаёт будущий подтверждённый HTTPS origin. До явного включения индексации все страницы получают `noindex` в meta и HTTP-заголовке. Preview всегда закрыт от индексации и не публикует Sitemap в robots.txt; обход HTML разрешён для чтения noindex. После готовности основного домена `NUXT_PUBLIC_SITE_INDEXABLE=true` разрешает индексацию корректного публичного HTTPS origin и серверный 301 для его HTTP/www-алиаса с сохранением пути и query. Невалидный локальный origin при включении индексации отвергается. Настройки платформы/proxy должны соответствовать этому направлению. Старый `/index.html` перенаправляется 301 на `/`. Шесть архивных демо сохранены.

Метрика отключена по умолчанию. Задайте `NUXT_PUBLIC_METRIKA_ID` после создания своего счётчика и проверки его настроек. Единственный механизм — `useAnalytics` + клиентский plugin: состояния `unknown/accepted/rejected`, запись `as-analytics-consent-v1` содержит `status/version/chosenAt`. Старые, повреждённые и неверсионные записи не разрешают аналитику. При смене целей увеличьте `CONSENT_VERSION` в `shared/utils/analytics-consent.ts`. Без localStorage явный выбор действует в текущем открытом документе. Изменения и очистка хранилища синхронизируются между вкладками через storage event.

Скрипт загружается после согласия, init вызывается после загрузки с повторной проверкой выбора. Для SPA используется `defer: true` и один `hit` на изменение pathname, без query/hash и внешнего referer. Отказ вызывает поддерживаемый `destruct`, блокирует цели и очищает доступные `_ym*` cookie/localStorage/sessionStorage. Сторонние/HttpOnly cookie и уже переданные данные удалить этим способом нельзя. Вебвизор, карты кликов, ссылки, хеши, Ecommerce, YTM, заголовки и таймер точного отказа отключены. События берутся из фиксированного списка; дополнительных данных формы и квиза в них нет. Раздел политики: `/privacy#analytics`, настройки доступны всегда в футере. Баннер закреплён снизу справа; на телефонах занимает доступную ширину с отступами. Под футером резервируется место по фактической высоте баннера, чтобы его ссылки оставались доступны. Модальные меню и квиз открываются поверх баннера в верхнем слое браузера.

Перед включением ID **в кабинете Метрики** отключите автоматические цели, дополнительные настройки отслеживания/Advanced Matching, запись взаимодействий, сбор контактов и Яндекс Тег Менеджер; не подключайте дополнительные теги. Эти настройки аккаунта не контролируются целиком клиентским кодом. Проверьте реальные запросы на собственном счётчике. Официальные источники: [SPA и destruct](https://yandex.ru/support/metrica/ru/code/counter-spa-setup), [параметры init](https://yandex.ru/support/metrica/ru/code/counter-initialize), [cookie](https://yandex.ru/support/metrica/ru/general/cookie-usage), [автоматические цели](https://yandex.ru/support/metrica/ru/general/auto-goals).


## Развёртывание

Текущий этап — локально, без публикации. [Инструкция](docs/deployment.md) содержит нативный вариант Nginx/Node/PostgreSQL/systemd и будущие Dockerfile/Compose. Используйте новый deploy/nginx-backend.conf.template, отдельные app/worker/maintenance окружения и проверенное шифрование backup. Сервер и данные production должны размещаться в РФ после выполнения применимых обязанностей оператора. Docker-файлы в текущем окружении не запускались.

## Проверки браузером

```powershell
npx playwright install chromium firefox webkit
# В другом терминале: npm run dev. Ключи Telegram должны быть пустыми.
npm run test:browser
```

Для production-проверки запустите сборку с `NUXT_PUBLIC_SITE_URL=http://127.0.0.1:3000` в окружении процесса, без ключей Telegram. Можно переопределить `TEST_BASE_URL`. Скрипт проверяет 18 страниц × 7 ширин, картинки, переполнение, метаданные, меню, фильтры, состояния формы, серверные HTTP-ошибки, старые URL и 404. Сохраняет отчёт и скриншоты в `test-results/`. Firefox/WebKit отмечаются отдельно; отсутствующий движок не считается пройденным тестом. Итог фактических запусков — `docs/VERIFICATION.md`.

## До публикации — действия владельца

Окончательные юридические тексты пока **не готовы**: уточните полные реквизиты оператора, хранение, локализацию, допустимость Telegram/трансграничной передачи и необходимые уведомления. Согласуйте с юристом политику и отдельное согласие; затем обновите shared/legal.ts, /privacy и опубликуйте новую неизменяемую версию согласия через consent:publish. До этого не включайте приём реальных заявок.

Опыт с 2018 года, frontend с 2020 года, Vue 3 / Composition API / TypeScript / JavaScript, работа с ИИ и Telegram-ботами с админками с 2025 года и полное авторство десяти сайтов подтверждены владельцем. Материалы отдельных Vue- и bot-кейсов ещё нужны; текущие сайты честно отмечены как HTML/CSS/JavaScript. Фиксированные цены, сроки и коммерческие результаты не придуманы. Оставшиеся данные и условия запуска перечислены в `OWNER_INPUT_NEEDED.md`.

## UX-доработки текущего сайта

На главной — четыре избранных проекта из десяти и заметная ссылка на остальные работы. Индивидуальные обложки собираются из реальных материалов; источники — `docs/portfolio-cover-sources.json`. Фото, квиз, маршруты и существующая интеграция сохранены. Подробный отчёт — `docs/UX_REVIEW.md`.

Дополнительные проверки: `npm run test:ux` (доступность, тип услуги в заявке, минимальная форма), `npm run test:quiz` (квиз, клавиатура, ошибки и повторная отправка). Для проверки сборки задайте `TEST_BASE_URL` с адресом запущенного preview. `test:browser` проверяет серверный API и должен запускаться только на изолированном процессе без Telegram-ключей.

## Три направления работы

Основные услуги: `/services/websites` — сайты под ключ для бизнеса, `/for-agencies` — frontend на Vue 3 и TypeScript для студий и дизайнеров. Telegram-боты с административными панелями представлены отдельной широкой карточкой и страницей `/services/automation`. Адрес существующей страницы сохранён. В меню доступны все три направления.

Направление передаётся через `?service=websites|frontend|telegram|automation#brief` и отображается в поле «Направление проекта». Старые ссылки с `automation` сохранены; бот и автоматизация — отдельные значения. CTA формы подстраивается под выбор, сервер получает направление в `projectType`. Квиз содержит отдельную frontend-ветку. Общие кейсы содержат бизнес-задачу, структуру и тексты, техническую реализацию; отдельных копий для аудиторий нет.

`npm run test:audiences` проверяет три пути от меню до заявки, SEO и все десять общих кейсов. Артефакты — `test-results/audience-report.json`. Итог комплексной доработки — `docs/MASTER_DELIVERY.md`; первоначальный аудит — `docs/MASTER_AUDIT.md`.

### Vercel и дополнительные проверки

Nitro автоматически выбирает preset платформы. `vercel.json` использует Nuxt; локальная проверка артефакта без публикации: `$env:NITRO_PRESET='vercel'; npm run build`. На Vercel доверенные адреса deployment берутся из серверных системных переменных; произвольный Host не разрешает отправку формы. Для serverless нужен общий ограничитель частоты или правило платформы — локальная Map не покрывает все инстансы. Все ключи задаются в окружении хостинга.

`test:browser`, `test:ux`, `test:quiz`, `test:audiences` проверяют 320, 375, 390, 768, 1024, 1280 и 1440 px. `test:analytics` использует подмену Метрики, `test:security` проверяет headers, Origin и отсутствие секретов в клиенте, `test:domain` — правила основного/тестового доменов на изолированном локальном сервере. `test:performance` сохраняет Lighthouse HTML/JSON. Для проверок используйте изолированную production-сборку без Telegram-ключей; необходимые публичные настройки аналитики и флаг индексации описаны в итоговом отчёте. Эти проверки не заменяют согласованный тест реальной доставки на хостинге.

### Проверка cookie и Метрики

В локальном режиме `npm run dev` полный баннер показывается и без ID счётчика для демонстрации интерфейса. Это не включает загрузку Метрики. Сохранённый выбор учитывается как обычно; повторно открыть баннер можно через «Настройки cookie» в футере. В production без ID первоначальный баннер скрыт.

После `npm run build` запустите две отдельные локальные копии сборки (каждый блок — в своём PowerShell). ID `1` здесь — исключительно фикстура теста: Playwright перехватывает запрос скрипта и не отправляет посещения Яндексу. Не переносите этот ID в окружение сайта.

```powershell
$env:HOST='127.0.0.1'
$env:PORT='3011'
$env:NUXT_PUBLIC_SITE_URL='http://127.0.0.1:3011'
$env:NUXT_PUBLIC_METRIKA_ID='1'
$env:TELEGRAM_NOTIFICATION_MODE='mock'
$env:LEAD_COLLECTION_ENABLED='false'
node .output/server/index.mjs
```

```powershell
$env:HOST='127.0.0.1'
$env:PORT='3012'
$env:NUXT_PUBLIC_SITE_URL='http://127.0.0.1:3012'
$env:NUXT_PUBLIC_METRIKA_ID=''
$env:TELEGRAM_NOTIFICATION_MODE='mock'
$env:LEAD_COLLECTION_ENABLED='false'
node .output/server/index.mjs
```

В третьем терминале:

```powershell
$env:TEST_BASE_URL='http://127.0.0.1:3011'
$env:TEST_DISABLED_BASE_URL='http://127.0.0.1:3012'
npm run test:analytics
npm run test:cookie
```

`test:analytics` проверяет сохранение/перезагрузку, один init, отсутствие дублирующих hit и query/hash в вызовах, консервативные настройки, события квиза/формы без персональных данных, отзыв и очистку только хранилища Метрики. При отказе проверяется независимый флажок согласия формы и отправка с подменённым API. `test:cookie` проверяет отсутствие ID, 320/390/768/1440 px, клавиатуру, axe WCAG, запрещённый localStorage, старую версию записи, отказ во время загрузки и синхронизацию вкладок. Отчёты и изображения — в `test-results/analytics-report.json`, `cookie-edge-report.json`, `cookie-*.png`.

Для ручной проверки собственного счётчика откройте DevTools → Network, включите Preserve log и фильтр `yandex`. Очистите данные сайта, перезагрузите: запросов Метрики быть не должно. После «Принять все» ожидается загрузка tag.js, затем просмотры при смене страниц. Query/hash и данные заявки не должны попадать в полезную нагрузку. Через «Настройки cookie» выберите «Только необходимые», затем перезагрузите: скрипт не должен загружаться. Повторите без ID — первоначального баннера нет, настройки сообщают об отключённом сервисе.

Историческая проверка публичного сайта до нового backend (23 ноября 2026): `npm run lint`, `npm run typecheck`, `npm run test` (82 теста), `npm run build` (node-server), `npm run test:analytics`, `npm run test:cookie`, `npm run test:quiz` (7 ширин, axe без нарушений), `npm run test:security`. Проверки браузера выполнены в Chromium. Реальный счётчик, его кабинет, Firefox/WebKit, физические телефоны и реальная доставка Telegram в этой задаче не проверялись.

Оставшиеся вопросы владельцу перечислены в `OWNER_INPUT_NEEDED.md`: реквизиты/адрес оператора, размещение и сроки хранения обращений, условия Telegram и локализации, фактические настройки будущего счётчика. В архивных HTML-демо есть внешние Google Fonts, jQuery CDN и Google Maps iframe; эти отдельные документы не используют Nuxt-механизм согласия и требуют отдельного разбора внешних подключений. В основном Nuxt-приложении сторонняя аналитика кроме подготовленной Метрики не обнаружена.

Актуальный аудит достоверности контента: `docs/TRUST_CONTENT_AUDIT.md`. В публичном сайте нет клиентских отзывов, рейтингов и ссылок на Kwork. Исторические документы и исходные архивы в `docs/` не являются описанием текущего публичного контента. Проверка: `npm run test:trust` (по умолчанию локальный порт 3000; можно задать `TEST_BASE_URL`).

## Резервное копирование: этап 3.1

Локальный backup/restore завершён: существующий архив восстановлен в новую portfolio_restore_test_b058408797 через pg_restore, manifest совпал, права/ограничения/sequence, отдельное приложение и повторное уничтожение по актуальному ledger проверены. Временный сервер остановлен, основной .env не менялся. 211 тестов прошли, без пропусков и ошибок; отдельный integration-набор — 18. Production-шифрование/расписание/ротация ещё не проверены. Результаты, команды и будущая очистка — [BACKUP_RESTORE_REPORT.md](docs/BACKUP_RESTORE_REPORT.md).

## Служебный Telegram: этап 4

Для существующего @SpichakLeadsBot выполнены защищённая private-привязка и три контролируемые реальные отправки (диагностика, форма, квиз). PostgreSQL/outbox/sent и кабинет проверены, основной режим восстановлен в mock. Владелец отдельно подтвердил получение всех трёх сообщений; API-ответ этим подтверждением не подменялся. CLI: telegram:setup, telegram:check, telegram:test -- --real; локальный real-worker допускается только с --once и --task-id=UUID. Автотесты не используют настоящую сеть. Фактический итог: [TELEGRAM_INTEGRATION_REPORT.md](docs/TELEGRAM_INTEGRATION_REPORT.md).

## Административный интерфейс: этап 5

Кабинет переработан на существующих shadcn-vue/Reka UI: независимые светлая/тёмная/системная темы, мобильная навигация, реальные графики PostgreSQL, фильтры и быстрый просмотр, карточка/заметки, privacy-процедуры без ввода UUID и безопасные настройки mock-уведомлений. Production readiness остаётся false. Текущие результаты — [ADMIN_UI_REFACTOR_REPORT.md](docs/ADMIN_UI_REFACTOR_REPORT.md), работа с кабинетом — [admin-user-guide.md](docs/admin-user-guide.md). Проверка на отдельной test-БД: npm run test:admin-ui, последовательно с другими DB/E2E-проверками.

## Этап 6: аудит персональных данных

[Основной отчёт](docs/LEGAL_PD_AUDIT_REPORT.md) и [действия оператора](docs/legal/OPERATOR_ACTIONS.md) — основные документы для следующего разбора. [Внутренние проекты и источники](docs/legal/README.md). Завершение локальных проверок не разрешает production; Telegram mock, аналитика отключена.

## Настоящие локальные Telegram-уведомления — 01.12.2026

По запросу владельца включена доставка новых заявок в существующий служебный бот: real + явный ALLOW_LOCAL_REAL_TELEGRAM=true. Worker ограничен development/loopback/portfolio_dev/portfolio_app; тесты принудительно используют mock, production readiness остаётся false. Старая заявка №6 из mock не переотправлялась. Текущий результат и запуск — [TELEGRAM_LOCAL_REAL_REPORT.md](docs/TELEGRAM_LOCAL_REAL_REPORT.md).


## Реквизиты уведомлений Telegram — 01.12.2026

Новые уведомления включают номер, дату по Москве, услугу, источник и кнопку карточки. Контакты и свободный текст не отправляются. Добавлена связь outbox с заявкой и безопасный возврат на карточку после входа. Подробнее: [TELEGRAM_LEAD_DETAILS_REPORT.md](docs/TELEGRAM_LEAD_DETAILS_REPORT.md).

