# Итоговый отчёт по backend, 29 ноября 2026 года

Актуальный результат 30.11.2026: локальные backup/restore и служебный Telegram завершены; владелец подтвердил получение диагностики и уведомлений формы/квиза. 240 тестов, 24 integration, typecheck/lint/build/E2E/security прошли. Основной режим mock, production readiness=false. Полная текущая сводка — [TELEGRAM_INTEGRATION_REPORT.md](TELEGRAM_INTEGRATION_REPORT.md).


Историческое дополнение второго этапа: [LOCAL_INTEGRATION_REPORT.md](LOCAL_INTEGRATION_REPORT.md). Роли и обе базы созданы через [pgAdmin](pgadmin-local-setup.md), миграции/ограниченные права применены; три подключения, 13 таблиц / 33 индекса / 11 FK в каждой базе и изоляция проверены. Создан development-администратор admin. **198 тестов прошли без пропусков/ошибок**, полный browser-E2E, typecheck/build/security прошли. Отдельно проверены вход admin, сохранение/изменения через portfolio_app, постоянный mock-worker и logout. Исправлены bootstrap CASE, setup/.env ACL, test-миграции, default privileges, загрузка .env тестами, exit code worker, роль backup, Windows Nuxt dev peer и доступные имена полей карточки. Backup/restore позднее подтверждён в [BACKUP_RESTORE_REPORT.md](BACKUP_RESTORE_REPORT.md), реальный Telegram — в [TELEGRAM_INTEGRATION_REPORT.md](TELEGRAM_INTEGRATION_REPORT.md). Ниже сохранён исторический отчёт первого этапа (172 теста); актуальный статус — в отдельном отчёте.

В текущем локальном репозитории реализован фундамент приёма и обработки заявок. PostgreSQL установлен и доступен, но **проектные базы и credentials ещё не настроены**, что подтвердил владелец. Поэтому фактическое сохранение, применение SQL-миграций и успешный вход с PostgreSQL в этом сеансе не подтверждены. Это условие нельзя заменить mock-успехом. Остальные компоненты реализованы и проверены доступными способами; публичный production-приём остаётся выключенным.

## 1. Исходное состояние

Nuxt 4.6.4 / Vue 3.5.46 / Nitro 2.13.6 / TypeScript / npm, SSR, Tailwind и существующие shadcn-компоненты. Общая форма в контактных секциях и финале квиза. Квиз — пять веток, по пять вопросов, 925 комбинаций, без числового расчёта цены. Старый /api/lead отправлял персональные данные синхронно в Telegram, без БД, очереди и админки. В checkout уже были незакоммиченные изменения дизайна и зависимостей; они сохранены. Во время работы появлялись также изменения архивных демо из параллельной работы — они не откатывались. Детали и исходные проверки: [BACKEND_AUDIT.md](BACKEND_AUDIT.md).

## 2. Выполненные работы

Добавлены Drizzle/pg, Zod, Nuxt Auth Utils; основной стек не обновлялся. Реализованы схема/миграции, сервисы заявок/согласий/авторизации/заметок/аудита/privacy, PostgreSQL rate limits и transactional outbox, отдельный worker, CLI-команды, защищённые API и мини-админка. Все рабочие экземпляры LeadForm используют единый useLeadSubmission. Введены fail-closed настройки, отдельное согласие, версии документов и общая логика квиза. Существующие компоненты, темы и публичные URL переиспользованы. Добавлены инструкции без Docker и будущие инфраструктурные шаблоны.

## 3. Архитектура

Форма/квиз → versioned Nitro API → Zod/Origin/лимиты/идемпотентность → одна PostgreSQL-транзакция (lead + consent + event + outbox) → независимый worker → общее Telegram-уведомление. Кабинет обращается к защищённому admin API. Telegram не участвует в подтверждении сохранения. HTTP, бизнес-операции, DTO и Drizzle разделены; детали и схема — [architecture.md](architecture.md).

## 4. Существенные файлы

| Группа | Файлы / назначение |
|---|---|
| Конфигурация | .env.example, server/config.ts, shared/legal.ts, nuxt.config.ts; локальный и production gate, оператор, документы, auth |
| База | server/db/index.ts, schema.ts, drizzle.config.ts, drizzle/0000_*.sql, 0001_consent_integrity.sql; пул, 13 таблиц, ограничения и неизменяемость согласия |
| Сервисы | server/services/{leads,consents,auth,passwords,rate-limits,telegram,notifications,admin-leads,privacy,audit}.ts |
| HTTP | server/api/v1/*, server/api/admin/v1/*, server/utils/{http,admin-auth,admin-route,errors}.ts, server/middleware/zz-admin.ts |
| Формы | app/composables/useLeadSubmission.ts, LeadForm.vue, ProjectQuiz.vue; shared/schemas, shared/quiz.ts и shared/lead-intent.ts |
| Кабинет | app/layouts/admin.vue, app/pages/admin/*, app/components/admin/*, useAdminApi.ts, middleware/admin.ts, assets/css/admin.css |
| Изоляция | app/app.vue и layouts/default.vue, analytics plugin/composable, robots.txt; SSR публичного сайта сохранён |
| CLI | scripts/db-migrate.ts, create-admin.ts, seed-dev.ts, notification-worker.ts, telegram-*.ts, privacy-*.ts, backup.ts, replay-erasure.ts, scripts/sql/* |
| Проверки | tests/backend-*.test.ts, tests/integration/backend.test.ts, scripts/backend-e2e.ts, scripts/backend/{admin-ui-check,browser-fixtures}.mjs; существующие тесты адаптированы к новому контракту |
| Развёртывание | deploy/Dockerfile, compose.production.yml, nginx-backend.conf.template, новые systemd service/timer файлы |
| Документация | README и документы architecture/local-development/database/api/telegram-setup/security/personal-data/backup-and-restore/deployment/production-checklist/crm-integration |

Git diff также содержит прежние и параллельные изменения пользователя; общий список git diff нельзя приписывать только этой задаче. Коммиты, push, публикация и разрушительные Git-операции не выполнялись.

## 5. PostgreSQL

Обнаружены PostgreSQL/psql/pg_dump/pg_restore 18.1, служба запущена, 127.0.0.1:5432 принимает подключения. Другие базы не просматривались и не изменялись. Подготовлены отдельные portfolio_dev / portfolio_test, app/migrator/test роли и SQL минимальных прав. В схеме UUID, timestamptz, последовательность номера, FK, индексы и CHECK; unique idempotency key, единственная активная версия согласия, lease очереди. Таблицы и индексы — [database.md](database.md). Генерация миграций выполнена; повторная генерация сообщает об отсутствии изменений. SQL-применение ещё требует credentials.

## 6. API

POST /api/v1/leads, GET /api/v1/consent, GET /api/health, alias /api/lead с новым строгим контрактом. Admin API v1: login/session/logout, dashboard, list/search/manual/detail/patch/history/archive, CRUD заметок, privacy requests/actions/export, notifications/settings/retry. Контракты, обязательные поля и коды — [api.md](api.md). Публичных GET/edit/delete заявок нет. Неизвестные поля и административный mass assignment отклоняются; повтор same payload возвращает прежний результат, изменённый payload с тем же ключом — 409. Тело ограничено 16 KiB, поиск ПД передаётся POST.

## 7. Формы и квиз

Подключены контактные секции главной, контактов, услуг, агентств, портфолио и карточек проектов, а также финал квиза. Публичный дизайн не заменялся. У формы остался один выбранный контакт, без новых обязательных телефона/email/имени. Флажок согласия изначально пуст и отделён от политики/аналитики. Ошибка сохраняет ввод, успех появляется после commit и очищает контактные поля. Ключ повторяется при сетевом сбое и обновляется после изменения заявки. Квиз сохраняет пять строгих ответов и версию; рекомендация пересчитывается сервером общей логикой. Unit-проверки сохраняют исходные 925 комбинаций; DB-проверки пяти веток подготовлены. Архивные HTML-демо не подключались к сбору: их формы отключены.

## 8. Административная панель

Маршруты /admin/login, /admin, /admin/leads, /admin/leads/:id, /admin/privacy, /admin/settings. Есть реальные запросы статистики PostgreSQL, серверный поиск/фильтры/сортировка/пагинация 10/25/50, статусы/приоритеты, заметки с редактированием/удалением, история, ручной ввод, архивирование, согласия и privacy, очередь/retry/pause, logout/revoke-all. В production нет встроенных демонстрационных показателей. Отдельный тёмный layout, состояния загрузки/ошибки/пустого результата, подтверждения опасных действий. Создание администратора — npm run admin:create под мигратором, скрытый ввод, без известного пароля. Пять экранов × три ширины проверены UI-фикстурами Playwright; реальный DB-вход остаётся непроверенным.

## 9. Telegram

disabled по умолчанию, mock без сети, real через официальный исходящий Bot API; token/chat ID серверные и заменяемые. Шаблон фиксированный, без ID/номера/контактов/текста/ответов. Кнопка — только общий HTTPS /admin/leads, без localhost, query и токенов. Worker использует SKIP LOCKED, lease token, восстановление, ограниченные попытки, backoff, retry_after и timeout. Моки и ошибки 401/403/429/500/network/timeout проверены unit-тестами; ручная CLI mock-проверка вернула sent. Реальный token/chat ID не предоставлены, реальной отправки не было. Инструкция: [telegram-setup.md](telegram-setup.md).

## 10. Персональные данные

Самостоятельные /privacy и /consent сохранены и актуализированы; центральный оператор не получает выдуманных реквизитов/статуса. Неизменяемые снимки, SHA-256 и серверное время; публичная заявка и согласие атомарны. Есть проверенные запросы доступа/уточнения/отзыва/ограничения/уничтожения, JSON export без public-файла, блокировка обработки при retention/withdrawal, физическое cascade-удаление и реестр предотвращения восстановления. Сроки development обозначены тестовыми; production требует обоснования оператором. Подробности и неисполненные организационные обязанности — [personal-data.md](personal-data.md). Официальные юридические ресурсы при проверке отвечали таймаутами, полная актуальная редакция закона не подтверждена; соответствие 152-ФЗ автоматически не заявляется.

## 11. Безопасность

Scrypt с солью, sealed HttpOnly/SameSite cookie, Secure в production, серверная сессия с отзывом/активностью/версией, PostgreSQL rate limits login/IP, Origin и CSRF, строгие схемы и безопасные DTO, row lock/revision, защита от SQLi/IDOR/mass assignment, безопасное текстовое отображение. Admin API и страницы no-store/noindex/DENY; публичный sitemap не включает кабинет, аналитика исключена. Проверка client bundles/SSR не обнаружила Telegram transport или настроенных секретов. Production gate с тестовым документом закрыт. Это не внешний pentest и не формальная OWASP-сертификация; ограничения CSP/организационные меры — [security.md](security.md).

## 12. Проверки

Исходно: 106 тестов, typecheck и lint без ошибок (4 прежних предупреждения). После реализации: 172 unit/контрактных теста прошли, 17 PostgreSQL-тестов пропущены; typecheck прошёл, ESLint 0 ошибок и те же 4 предупреждения. Production build успешно выполнен; из-за параллельного процесса, перезаписывающего .output, финальная QA-сборка использовала отдельный каталог .data/backend-output. Smoke: 1440/768/390 px, валидация, неотмеченное согласие, закрытый API, отсутствие Метрики и admin в sitemap, без overflow/JS-ошибок. Admin UI: 5 экранов × 3 ширины с явными тестовыми фикстурами. Security HTTP/bundle-проверка пройдена. npm audit и npm audit --omit=dev — 0 уязвимостей после узкого override транзитивного esbuild Drizzle Kit.

Дополнительно выполнен scripts/quiz-check.mjs: семь ширин 1440/1280/1024/768/390/375/320, все пять направлений и вариант Telegram-бота, возврат/переключение ветки, клавиатура, copy/fallback, error/retry/success через mock, structured answers, axe=0 и отсутствие overflow. Реального сохранения в PostgreSQL этот тест не подтверждает.

Команды db:migrate, test:integration и полный test:e2e вызваны и корректно отказались работать без проектных URL; их нельзя считать пройденными DB-тестами. Реальное выполнение миграций, Pg-транзакции/конкурентность, авторизация и privacy на БД, backup/restore, age, Nginx/systemd/Docker и real Telegram не проверены. Первую попытку браузерного dev-теста прервала нехватка памяти, затем smoke успешно повторён на сборке. Остальные старые browser scripts не запускались заново: контракт mocks адаптирован, актуальный выполненный набор указан здесь. Тесты не удалялись.

## 13. Локальный запуск

Точный порядок с PowerShell-командами и URL: [local-development.md](local-development.md). Последовательность: проверить уже установленный PostgreSQL → выполнить scripts/sql/bootstrap.sql административным psql → дополнить локальную .env отдельными URL/secrets → npm ci → npm run db:migrate → применить app-permissions.sql владельцем → npm run admin:create → npm run dev → во втором терминале npm run worker:notifications → синтетическая форма/seed → unit/integration/E2E. Кабинет: http://127.0.0.1:3000/admin/login . Docker и production-домен не нужны.

## 14. Будущее развёртывание

Нативный российский VPS с Nginx/Node/PostgreSQL/systemd и отдельным worker; альтернативно Dockerfile/Compose с непривилегированными app/worker и внешней закрытой PostgreSQL. Подготовлены HTTPS/reverse-proxy шаблон, maintenance/backup timers, pg_dump, потоковый SHA-256 и fail-closed age-шифрование production backup/реестра. Ключи, место, расписание, ACL и ротацию задаёт оператор. Восстановление — только отдельная пустая база и применение актуального реестра уничтожений до доступа. См. [deployment.md](deployment.md), [backup-and-restore.md](backup-and-restore.md), [production-checklist.md](production-checklist.md).

## 15. Подготовка к CRM

Стабильные UUID, версия API, DTO и сервисы отделены от UI/HTTP/таблиц; накопленные данные сохраняются. Прямой внешний доступ к БД и бессрочный универсальный ключ не создавались. Отдельная CRM позднее потребует OIDC/OAuth/BFF либо узкого server-to-server доступа, scopes/отзыва/аудита и синхронизации privacy-ограничений. Clients/identities/conversations/messages заранее не создавались. Telegram Business/переписки — отдельное будущее проектирование. См. [crm-integration.md](crm-integration.md).

## 16. Действия владельца

**Сейчас, для полного локального запуска:**

1. Создать две отдельные проектные БД и три роли через подготовленный SQL, используя существующий административный доступ PostgreSQL.
2. В своём .env настроить DATABASE_URL, MIGRATION_DATABASE_URL, TEST_DATABASE_URL/CONFIRM и независимые секреты; включить только локальные синтетические заявки, Telegram mock.
3. Применить миграции/права, создать администратора, запустить Nuxt и worker по инструкции; выполнить integration/E2E и проверить синтетические заявки. Пароли не отправлять в чат.

**Только перед будущей публикацией:**

1. Подготовить российскую инфраструктуру, домен/HTTPS, закрытую БД, права и служебные процессы.
2. Заполнить и юридически проверить реквизиты/документы, основания/сроки, уведомления и меры ИСПДн; опубликовать финальную версию согласия.
3. Проверить real Telegram, Nginx/CSP/SEO/аналитику, backup/age/restore/реестр, мониторинг/maintenance и выбранный нативный/Docker вариант.
4. Только затем подтвердить production readiness, включить приём и отдельно индексацию.

## 17. Известные ограничения

Нет проектных БД/credentials, реального Telegram token/chat ID, окончательных реквизитов, production-инфраструктуры и домена. PostgreSQL SQL/права и полноценный end-to-end остаются непроверенными. В privacy/settings списки последних запросов/задач ограничены 100, без отдельной пагинации истории; основной список заявок пагинируется. Уточнение редактирует контакт/имя и удаляет заметки с возможными старыми контактами, но не является универсальным редактором ПД в произвольном свободном тексте. Ручная фиксация внешнего согласия, MFA, мониторинг с уведомлениями, автоматическая backup-ротация/удалённое копирование и более сложные CRM-права — последующее проектирование. Age и инфраструктурные файлы не проверены запуском. Полнота юридической редакции не подтверждена. До устранения этих условий реальный публичный приём оставлен заблокированным.
