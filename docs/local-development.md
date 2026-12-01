# Локальная разработка без Docker

Используйте уже установленный PostgreSQL 18.1. VPS, домен, Docker и Telegram token не нужны. Все контакты при проверке должны быть синтетическими: например `sample@example.test`. Реальные данные клиентов не используйте.

На текущем компьютере первоначальная настройка уже выполнена: project-specific роли и обе базы созданы, миграции/права применены, local development включён, пользователь кабинета admin создан. Для ежедневной работы достаточно раздела 4. Текущие проверки и ограничения — [LOCAL_INTEGRATION_REPORT.md](LOCAL_INTEGRATION_REPORT.md). Не повторяйте первоначальный bootstrap или подготовку credentials без необходимости.

## 1. Создание отдельных ролей и баз

Для текущего компьютера используйте [точную инструкцию pgAdmin Query Tool](pgadmin-local-setup.md): существующее административное подключение уже авторизовано, вводить или сбрасывать пароль postgres не требуется. Комплект из восьми обычных SQL-файлов находится в `.data/pgadmin/`; согласованные новые credentials уже подготовлены в защищённом `.env`. Подготовка ещё не означает, что SQL выполнен. Порядок: postgres 01–05 (каждый CREATE DATABASE отдельно, Auto commit ON) → portfolio_dev 06 → portfolio_test 07 → диагностика/миграции → portfolio_dev 08 → итоговая диагностика. Готовые SQL-блоки, защита паролей и точные команды находятся в инструкции.

Альтернативный путь, только если известен существующий административный пароль PostgreSQL, — интерактивный помощник из обычного PowerShell:

```powershell
Set-Location 'D:\apps_codex\my-portfolio-new'
npm run db:setup:local
```

Помощник использует существующий PostgreSQL на 127.0.0.1:5432, скрыто запрашивает имя и пароль существующего администратора (обычно postgres). Этот административный пароль не сохраняется и не передаётся в аргументах. Только новым выделенным ролям генерируются случайные пароли; PostgreSQL получает SCRAM verifier, credentials сохраняются в локальный .env с NTFS-доступом только текущему пользователю и SYSTEM. Существующий session secret и неизвестные настройки сохраняются. Роли/базы помечаются `portfolio-local:v1`; совпадающие чужие или непроверенные объекты вызывают остановку до изменения. Повторный запуск не меняет известные пароли ролей и не пересоздаёт базы.

Установленный PostgreSQL, pg_hba.conf и глобальные настройки не изменяются. Если пароль администратора неизвестен, используйте уже авторизованный pgAdmin по инструкции выше. Пароль не нужно присылать в чат. Подготовка pgAdmin без подключения: `npm run db:prepare:pgadmin`; повторно использует три уже подготовленных URL, не меняет пароли PostgreSQL и оставляет приём выключенным. Отдельная подготовка только безопасных настроек без URL: `npm run env:local`. После успешных миграций/прав и диагностики включается только local development, Telegram mock; production readiness остаётся false.

Альтернатива для ручного управления SQL:

В PowerShell из корня проекта:

```powershell
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
& "$pgBin\pg_isready.exe" -h 127.0.0.1 -p 5432
& "$pgBin\psql.exe" -h 127.0.0.1 -U postgres -d postgres -f scripts/sql/bootstrap.sql
```

Последняя команда требует существующий административный пароль PostgreSQL. Он вводится в psql, не в чат. Скрипт создаёт роли `portfolio_migrator`, `portfolio_app`, `portfolio_test_runner` и базы `portfolio_dev`, `portfolio_test`, если они отсутствуют. Он не удаляет и не переименовывает базы, не изменяет pg_hba.conf и не создаёт production-базу. `\password` скрыто запрашивает пароли только новых ролей. Известные помеченные объекты проверяются и используются повторно; неизвестные совпадения останавливают выполнение. Если скрипт прервался до установки пароля новой роли, администратор должен завершить `\password ИМЯ_РОЛИ` и заполнить соответствующий URL в .env; бездумно удалять объекты или сбрасывать чужие пароли нельзя.

Административная роль используется только для первоначальной подготовки. Приложение работает под `portfolio_app`; миграции и создание администратора — под владельцем схемы `portfolio_migrator`. Тесты — под отдельным владельцем тестовой базы.

## 2. Зависимости и окружение

```powershell
npm ci
# Выполняйте копирование только если .env ещё нет.
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Nuxt Auth Utils может создать в `.env` только секрет сессии при первом dev/prepare. Если файл уже есть, дополните его вручную переменными из `.env.example`, не перезаписывая существующие секреты. Node проекта — 24.15.0, npm-скрипты выбирают его через node_modules/.bin. Системный Node 24.12 может выдавать предупреждение engines при установке; для серверного развёртывания установите поддерживаемый Node.

В локальном `.env` заполните (пароли примеров ниже — обозначения, не значения для использования):

```dotenv
APP_ENV=development
APP_BASE_URL=http://127.0.0.1:3000
DATABASE_URL=postgresql://portfolio_app:URL_ENCODED_PASSWORD@127.0.0.1:5432/portfolio_dev
MIGRATION_DATABASE_URL=postgresql://portfolio_migrator:URL_ENCODED_PASSWORD@127.0.0.1:5432/portfolio_dev
TEST_DATABASE_URL=postgresql://portfolio_test_runner:URL_ENCODED_PASSWORD@127.0.0.1:5432/portfolio_test
TEST_DATABASE_CONFIRM=portfolio_test
NUXT_SESSION_PASSWORD=SEPARATE_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
DATA_HMAC_SECRET=ANOTHER_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
ALLOW_LOCAL_TEST_LEADS=true
LEAD_COLLECTION_ENABLED=false
TELEGRAM_NOTIFICATION_MODE=mock
LEAD_RETENTION_DAYS=30
AUDIT_RETENTION_DAYS=90
```

Секреты генерируйте независимо, например `npm exec -- node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"` в своём терминале. Не используйте текстовые обозначения выше. Символы пароля в URL должны быть percent-encoded. `.env` исключён из Git. Тестовые документы и локальный режим нельзя выставлять в интернет: команда dev слушает только 127.0.0.1; сервер проверяет и socket peer, и hostname.

## 3. Миграции, права и администратор

```powershell
npm run db:migrate
npm run db:permissions
npm run db:migrate -- --test
npm run db:diagnose:local -- --enable-local
npm run admin:create
```

Миграции воспроизводимо создают таблицы и триггер неизменяемости документов; локальная версия согласия публикуется автоматически. `--test` проверяет изоляцию и применяет те же миграции через TEST_DATABASE_URL, не меняя .env и development-базу. Диагностика сверяет фактические роли/имена баз, таблицы, индексы, FK и минимальные права без вывода секретов. `db:permissions` предназначен только для локальной portfolio_dev; тот же SQL можно выполнить psql вручную. Пароль администратора кабинета выбирает владелец, ввод скрыт дважды, 14–256 символов; стандартного пользователя и известного пароля нет. Права применяйте после каждой миграции; будущим неизвестным таблицам доступ автоматически не выдаётся. При изменении текста или настроенного срока согласия увеличьте `operator.documentVersion` в `shared/legal.ts`, затем `npm run consent:publish`.

## 4. Приложение, worker и синтетические заявки

```powershell
npm run dev
# Второй терминал, из того же каталога:
npm run worker:notifications
# Третий терминал, необязательно:
npm run db:seed:dev
```

Сайт: http://127.0.0.1:3000/ ; кабинет: http://127.0.0.1:3000/admin/login . Для ручной проверки заполните форму контактов или любую ветку квиза адресом `sample@example.test`. Согласие отмечается отдельно. В кабинете проверьте карточку, историю и статус очереди. Mock не обращается в Telegram. `npm run worker:notifications -- --once` обрабатывает не более одной задачи и выходит. Остановка приложения и worker — Ctrl+C в соответствующих терминалах.

Для Windows named pipe Nuxt dev автоматически передаёт реальный TCP-адрес через проверяемую HMAC-подпись от внешнего listener. Отдельные флаги доверия proxy и отключение localhost-проверки не нужны. Служебный секрет генерируется только в памяти dev-процесса, в .env его добавлять не нужно. Production использует обычный TCP peer и игнорирует этот dev-механизм.

Seed добавляет пять примеров с разными источниками, статусами и приоритетами; не очищает таблицы, не создаёт пользователя и не отправляет настоящие уведомления. После создания администратора добавляет синтетические заметки. Seed разрешён только для portfolio_dev / portfolio_test и локального флага.

## 5. Проверки

```powershell
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run test:e2e
npm run build
```

`npm test` пропускает PostgreSQL-набор при отсутствии TEST_DATABASE_URL. Явная команда `test:integration` завершается ошибкой, если база не настроена. Тесты требуют имя базы с суффиксом `_test`, точное TEST_DATABASE_CONFIRM и отличие от DATABASE_URL. Тесты не выполняют DROP DATABASE, DROP SCHEMA или TRUNCATE. Полный E2E создаёт своего администратора со случайным паролем, запускает собственный локальный сервер на 3112 и использует только mock.

Полный перечень проверок, отличие UI-fixture/smoke от настоящего PostgreSQL E2E и порядок изоляции: [testing.md](testing.md). Не запускайте integration и E2E одновременно в одной test-базе. Ежедневно повторять bootstrap или миграции без изменения схемы не требуется: PostgreSQL → `npm run dev` → во втором терминале `npm run worker:notifications`.

Интерфейс без БД можно проверить отдельно: запустите сайт на 3101 (`npm run dev -- --port 3101`), затем `npm run test:e2e -- --smoke`. Этот режим **не подтверждает** сохранение или успешный административный вход. Скриншоты — test-results/backend.

Проверка production-сборки локально:

```powershell
$env:HOST='127.0.0.1'
$env:PORT='3101'
npm exec -- node --env-file-if-exists=.env .output/server/index.mjs
```

APP_ENV=development в локальном .env обязателен для тестовых документов в собранном сервере. Не выставляйте его на публичном сервере. Production Nitro сам `.env` не читает; используйте env-file либо окружение службы.

Типовые ошибки: 503 без DATABASE_URL — ожидаемо; `password authentication failed` — проверьте роль и percent-encoding; `permission denied` — примените app-permissions.sql владельцем; `CONSENT_NOT_CONFIGURED` — выполните миграции; `IMMUTABLE_DOCUMENT` — увеличьте версию; `ECONNREFUSED` — проверьте службу PostgreSQL. Не ослабляйте аутентификацию БД.

## Проверка восстановления — этап 3.1

Локальный restore завершён: архив восстановлен в portfolio_restore_test_b058408797, snapshot manifest совпал, права/ограничения, приложение на 3123 и два privacy replay проверены. Временный HTTP остановлен, основной 3000 и mock-worker продолжают работать; .env не переключался. Не повторяйте bootstrap, credentials или завершённый restore. Отчёт и точная будущая очистка — [BACKUP_RESTORE_REPORT.md](BACKUP_RESTORE_REPORT.md). Age/production-ротация остаются отдельной проверкой.

## Telegram: защищённая настройка

Токен хранится только в закрытом .env; наличие credentials не переключает mock на real. `npm run telegram:setup -- --bot=SpichakLeadsBot` скрыто запрашивает token и связывает профессиональный private chat одноразовым кодом на пять минут. Старый личный аккаунт не используется. `npm run telegram:check` не отправляет сообщение; `npm run telegram:test -- --real` явно отправляет одну диагностику. Локальные реальные outbox-учения — только отдельный scoped --once worker после проверки очереди и паузы основного mock; затем восстановить mock. Успешные реальные форма/квиз и точные ограничения описаны в [TELEGRAM_INTEGRATION_REPORT.md](TELEGRAM_INTEGRATION_REPORT.md), полный порядок/ротация — [telegram-setup.md](telegram-setup.md).

## Кабинет после этапа 5

Открывайте /admin на основном сервере 127.0.0.1:3000. Новые базы, роли и миграции этому UI-этапу не нужны. Режим Telegram остаётся mock; настройка секретов из интерфейса отсутствует. Руководство: [admin-user-guide.md](admin-user-guide.md).

Команда npm run test:admin-ui запускает свой сервер 3113 с portfolio_test, временным пользователем и синтетическими записями. Выполняйте её последовательно с npm test, test:integration, test:e2e, typecheck и build. Начиная с этапа 6 QA использует отдельный PORTFOLIO_BUILD_DIR в .data/qa-build и NUXT_IGNORE_LOCK=1 только в дочернем QA-процессе; основной dev может продолжать работать. Для production build рядом с dev задавайте PORTFOLIO_BUILD_DIR=.data/qa-build/build только окружению команды build. Отчёт/скриншоты/ledger находятся в закрытой .data/admin-ui-qa. После аварийного завершения сначала убедитесь, что собственный QA-процесс остановлен, затем node --env-file-if-exists=.env --import tsx scripts/cleanup-admin-ui-qa.ts удалит только записанные в ledger UUID в подтверждённой test-БД. Не запускайте cleanup одновременно с QA.

## Локальный аудит ПД, этап 6

Используются только синтетические данные, Telegram mock. Основной .env и credentials этап не переписывает. NUXT_PUBLIC_ANALYTICS_ENABLED по умолчанию false; наличие ID не включает счётчик. Изолированные сетевые проверки: npm run test:legal-pd после build (порты 3001/3011 должны быть свободны, основной dev на 3000 работает). Все внешние запросы проверки перехватываются, настоящий SDK не загружается. Финальное состояние: npm run test:legal-state. См. [отчёт](LEGAL_PD_AUDIT_REPORT.md).

Для итогового E2E готовой сборки после build: npm run test:e2e -- --production. Флаг выбирает .output вместо Nuxt dev; backend остаётся APP_ENV=test, только portfolio_test, loopback и Telegram mock. Это не разрешение production-приёма.

## Текущая доставка Telegram — 01.12.2026

Для этого проекта владелец отдельно разрешил постоянную настоящую локальную доставку. В рабочем .env установлены TELEGRAM_NOTIFICATION_MODE=real и ALLOW_LOCAL_REAL_TELEGRAM=true; APP_ENV остаётся development, readiness=false. Worker допускает этот режим только для loopback portfolio_dev/portfolio_app. После запуска npm run dev запустите в другом терминале npm run worker:notifications. Оба процесса сейчас работают; автозапуск после перезагрузки Windows не создавался. Примеры первичной подготовки выше по-прежнему используют mock, а env:local возвращает начальный mock: не повторяйте bootstrap для обычного ежедневного запуска. Подробнее: [TELEGRAM_LOCAL_REAL_REPORT.md](TELEGRAM_LOCAL_REAL_REPORT.md).

