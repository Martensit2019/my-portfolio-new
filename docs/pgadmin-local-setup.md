# PostgreSQL 18.1: настройка проекта через pgAdmin 4

Текущий компьютер, 29 ноября 2026: первоначальная настройка уже выполнена. Роли/базы созданы, SQL 06–07 и миграции применены, права SQL 08 выданы через `db:permissions`, диагностика прошла и local development включён. Пользователь кабинета admin создан по запросу владельца. Ниже сохранена инструкция первоначального развёртывания; повторно выполнять CREATE DATABASE и установку паролей не нужно. Актуальные результаты — [LOCAL_INTEGRATION_REPORT.md](LOCAL_INTEGRATION_REPORT.md).

Подготовлено для `D:\apps_codex\my-portfolio-new`. Используйте существующее авторизованное подключение pgAdmin: `postgres` → `127.0.0.1:5432`. Пароль этой роли не требуется менять или передавать проекту. Команды ниже создают только `portfolio_dev`, `portfolio_test` и три выделенные роли. Базы `booking`, `postgres`, `test`, их настройки и данные не изменяются; первоначальные команды лишь выполняются из подключения к `postgres`.

Файлы уже подготовлены в `.data/pgadmin/`, а три новых пароля и URL — в защищённом `.env`. Подготовка не подключалась к PostgreSQL: создание объектов и проверка подключения ещё не выполнены. Восстановить комплект при необходимости можно командой `npm run db:prepare:pgadmin`: она повторно использует уже подготовленные пароли, не подключается к БД и оставляет приём выключенным. После успешной настройки повторять подготовку не нужно.

`scripts/sql/bootstrap.sql` рассчитан на **psql**, содержит `\set`, `\if`, `\password`, `\connect`, `\gexec` и для Query Tool не подходит. Здесь приведён отдельный комплект обычного SQL без этих метакоманд.

## 1. Query Tool в базе postgres: проверка и роли

В дереве pgAdmin выберите существующий сервер → Databases → **postgres** → Query Tool. Откройте отдельную вкладку для настройки, включите **Auto commit** в меню выполнения. Не добавляйте `BEGIN`. Если предыдущая вкладка оставлена в транзакции, используйте новую вкладку; не откатывайте чужую незавершённую работу. Open File (`Ctrl+O`) загружает SQL-файл, Execute Script (`F5`) выполняет его. Проверяйте имя базы в статусе вкладки перед выполнением. Названия кнопок могут различаться между версиями. [Документация панели Query Tool](https://www.pgadmin.org/docs/pgadmin4/latest/query_tool_toolbar.html).

Сначала выполните только чтение:

```sql
SELECT current_user, session_user, current_database(),
       inet_server_addr(), inet_server_port();

SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
       rolreplication, rolbypassrls,
       shobj_description(oid, 'pg_authid') AS project_marker
FROM pg_roles
WHERE rolname IN ('portfolio_migrator', 'portfolio_app', 'portfolio_test_runner')
ORDER BY rolname;

SELECT datname, pg_get_userbyid(datdba) AS owner,
       shobj_description(oid, 'pg_database') AS project_marker
FROM pg_database
WHERE datname IN ('portfolio_dev', 'portfolio_test')
ORDER BY datname;
```

При первом запуске ожидается `current_user=postgres`, `current_database=postgres`, адрес `127.0.0.1`, порт `5432`; две выборки проектных объектов должны быть пустыми. Если имена уже заняты, сначала проверьте происхождение объектов. Не удаляйте их и не меняйте их пароли. `01-roles.sql` остановится при неизвестном совпадении; знакомые роли он не пересоздаёт. Если продолжаете собственную частично выполненную настройку, переходите к первому невыполненному шагу после проверки результатов, а не запускайте весь набор вслепую.

В этой же базе выполните **01-roles.sql** целиком:

```sql
-- Query Tool: база postgres, существующее подключение администратора.
DO $$ BEGIN IF current_database() <> 'postgres' THEN RAISE EXCEPTION 'Откройте Query Tool в базе postgres'; END IF; END $$;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT oid, rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles
    WHERE rolname IN ('portfolio_migrator', 'portfolio_app', 'portfolio_test_runner') LOOP
    IF shobj_description(item.oid, 'pg_authid') IS DISTINCT FROM 'portfolio-local:v1'
      OR item.rolsuper OR item.rolcreatedb OR item.rolcreaterole OR item.rolreplication OR item.rolbypassrls THEN
      RAISE EXCEPTION 'Existing role % is not a verified project role; no changes applied', item.rolname;
    END IF;
  END LOOP;
  FOR item IN SELECT d.oid, d.datname, r.rolname AS owner FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba
    WHERE datname IN ('portfolio_dev', 'portfolio_test') LOOP
    IF shobj_description(item.oid, 'pg_database') IS DISTINCT FROM 'portfolio-local:v1'
      OR item.owner <> (CASE item.datname WHEN 'portfolio_dev' THEN 'portfolio_migrator' ELSE 'portfolio_test_runner' END) THEN
      RAISE EXCEPTION 'Existing database % is not a verified project database; no changes applied', item.datname;
    END IF;
  END LOOP;
END $$;
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['portfolio_migrator', 'portfolio_app', 'portfolio_test_runner'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', role_name);
      EXECUTE format('COMMENT ON ROLE %I IS %L', role_name, 'portfolio-local:v1');
    END IF;
  END LOOP;
END $$;
SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname IN ('portfolio_migrator', 'portfolio_app', 'portfolio_test_runner') ORDER BY rolname;
```

Результат: ровно три проектные роли без административных флагов. Новые роли пока имеют `rolcanlogin=false`: без пароля вход невозможен.

## 2. Пароли новых ролей без открытого пароля в SQL

В той же вкладке базы **postgres**, через `Ctrl+O`, откройте локальный файл:

`D:\apps_codex\my-portfolio-new\.data\pgadmin\02-set-passwords.sql`

Выполните **весь файл один раз**, не отдельные `ALTER ROLE` из его середины. Он атомарно проверяет принадлежность всех трёх ролей проекту, отсутствие паролей, `NOLOGIN` и административных флагов, затем устанавливает пароли и `LOGIN`. Если роль уже настроена, весь блок откажется изменять пароли. При успешном повторном запуске настройки этот файл нужно пропустить, а не убирать проверки.

Готовый блок содержит только значения `SCRAM-SHA-256$…`, сформированные локально из случайных паролей; открытых паролей в SQL нет. PostgreSQL поддерживает хранение таких проверочных значений. Открытые пароли находятся только в соответствующих URL защищённого `.env`; в чат, терминальную команду или SQL их копировать не нужно. [Формат SCRAM в PostgreSQL 18](https://www.postgresql.org/docs/18/catalog-pg-authid.html).

Файл с SCRAM тоже считайте секретным: не публикуйте его и не включайте в снимки экрана. `.env` и SQL-файлы исключены из Git, NTFS ACL файлов разрешает доступ текущему пользователю Windows и SYSTEM. После выполнения очистите редактор, затем в **Query History** выберите именно запрос установки паролей и нажмите **Remove**. Очистка редактора сама по себе историю не удаляет; **Remove All** не используйте, чтобы сохранить постороннюю историю. Закройте вкладку без сохранения копии запроса. Серверное журналирование может отдельно сохранить проверочные значения — это ещё одна причина не передавать открытые пароли в DDL. [История Query Tool](https://www.pgadmin.org/docs/pgadmin4/latest/query_tool.html#query-history-panel).

## 3. Query Tool в postgres: две базы и CONNECT

**Каждую команду CREATE DATABASE выполняйте отдельным запуском.** Auto commit должен быть включён, транзакция не должна быть открыта. Не объединяйте два файла, `CREATE DATABASE` и следующий `COMMENT`, или весь этот документ в одно выполнение. PostgreSQL запрещает `CREATE DATABASE` внутри транзакционного блока. [PostgreSQL 18: CREATE DATABASE](https://www.postgresql.org/docs/18/sql-createdatabase.html).

После проверки отсутствия `portfolio_dev` выполните только **03-create-dev.sql**:

```sql
-- Выполнить отдельно, Auto commit ON, без BEGIN. Если база уже существует — не выполнять.
CREATE DATABASE portfolio_dev OWNER portfolio_migrator;
```

После проверки отсутствия `portfolio_test` выполните отдельным запуском только **04-create-test.sql**:

```sql
-- Выполнить отдельно, Auto commit ON, без BEGIN. Если база уже существует — не выполнять.
CREATE DATABASE portfolio_test OWNER portfolio_test_runner;
```

Если одна из этих баз уже была успешно создана вами в предыдущей попытке с указанным владельцем, повторную команду создания пропустите. Не создавайте альтернативные имена или дублирующие роли. При неожиданном владельце остановитесь для проверки.

После успешного создания обеих баз, по-прежнему в **postgres**, выполните **05-postgres-grants.sql**:

```sql
-- База postgres. Только после успешного создания двух новых проектных баз.
DO $$ BEGIN IF current_database() <> 'postgres' THEN RAISE EXCEPTION 'Откройте Query Tool в базе postgres'; END IF; END $$;
DO $$ BEGIN
 IF (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='portfolio_dev') IS DISTINCT FROM 'portfolio_migrator' OR (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='portfolio_test') IS DISTINCT FROM 'portfolio_test_runner' THEN RAISE EXCEPTION 'Не совпадают владельцы проектных баз'; END IF;
END $$;
COMMENT ON DATABASE portfolio_dev IS 'portfolio-local:v1';
COMMENT ON DATABASE portfolio_test IS 'portfolio-local:v1';
REVOKE ALL ON DATABASE portfolio_dev FROM PUBLIC;
REVOKE ALL ON DATABASE portfolio_test FROM PUBLIC;
GRANT CONNECT ON DATABASE portfolio_dev TO portfolio_app;
```

Теперь обновите узел Databases (Refresh) в дереве pgAdmin. `postgres` остаётся только существующей точкой административного подключения; ни таблицы, ни права этой базы не меняются.

## 4. Query Tool в portfolio_dev: подготовка схемы

Выберите **portfolio_dev** → новый Query Tool через то же административное подключение. Выполните **06-dev-before-migrations.sql**:

```sql
-- Открыть НОВЫЙ Query Tool именно в portfolio_dev.
DO $$ BEGIN IF current_database() <> 'portfolio_dev' THEN RAISE EXCEPTION 'Нужна база portfolio_dev'; END IF; END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO portfolio_migrator;
GRANT USAGE ON SCHEMA public TO portfolio_app;
ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public REVOKE ALL ON TABLES FROM portfolio_app;
ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public REVOKE ALL ON SEQUENCES FROM portfolio_app;
```

Неизвестные будущие таблицы автоматически не открываются роли приложения. Конкретные права выдаются после миграций.

## 5. Query Tool в portfolio_test: подготовка схемы

Выберите **portfolio_test** → новый Query Tool. Выполните **07-test-before-migrations.sql**:

```sql
-- Открыть НОВЫЙ Query Tool именно в portfolio_test.
DO $$ BEGIN IF current_database() <> 'portfolio_test' THEN RAISE EXCEPTION 'Нужна база portfolio_test'; END IF; END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO portfolio_test_runner;
```

Роль тестов владеет этой отдельной базой, поэтому может выполнять её миграции и удалять собственные синтетические записи. Доступ к development-базе ей не выдаётся. В базе с именем **test** ничего выполнять не нужно.

## 6. Назначение и точные привилегии

| Роль | База и права | Переменная |
| --- | --- | --- |
| `portfolio_migrator` | Владелец `portfolio_dev`: CONNECT, создание схем/таблиц/индексов/триггеров и миграции, публикация согласий, CLI создания администратора | `MIGRATION_DATABASE_URL` |
| `portfolio_app` | CONNECT только к проектной `portfolio_dev`, USAGE public; явные права на перечисленные ниже таблицы и sequence, без DDL | `DATABASE_URL` |
| `portfolio_test_runner` | Владелец отдельной `portfolio_test`: её миграции и тестовые данные; без CONNECT к `portfolio_dev` | `TEST_DATABASE_URL` |

У всех трёх ролей: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`. Членство в других ролях не назначается. Ограничение CONNECT здесь относится к двум проектным базам: у существующих чужих баз остаются их прежние ACL, включая возможный PUBLIC CONNECT; глобальные запреты на них не устанавливаются.

После миграций `portfolio_app` получает:

- SELECT, INSERT, UPDATE, DELETE: `sessions`, `leads`, `lead_notes`, `consents`, `idempotency_keys`, `notification_outbox`, `notification_settings`, `privacy_requests`, `rate_limits`.
- SELECT, INSERT: `audit_logs`, `lead_events`; изменять/удалять историю через эту роль нельзя.
- SELECT: `consent_versions`, `users`; UPDATE в `users` только колонок `session_version`, `updated_at` для отзыва сессий.
- USAGE, SELECT: `lead_number_seq`.
- Без CREATE в public, без TRUNCATE, REFERENCES, TRIGGER на таблицах, без записи версий согласия, создания/удаления пользователей. Владелец таблиц — migrator, приложение им не является.

## 7. Локальный .env и проверка подключений

`.env` уже дополнен и защищён; не заменяйте его `.env.example` и не выводите содержимое в чат. `db:prepare:pgadmin` записал **три согласованных URL**: пароль в каждом URL соответствует SCRAM из файла 02. Если вы самостоятельно замените пароль роли, этот комплект перестанет совпадать — сначала потребуется согласовать новые credentials безопасным способом.

| Ключ | Подготовленное значение / назначение |
| --- | --- |
| `DATABASE_URL` | `portfolio_app` → `127.0.0.1:5432/portfolio_dev`, пароль уже в файле |
| `MIGRATION_DATABASE_URL` | `portfolio_migrator` → та же `portfolio_dev`, отдельный пароль |
| `TEST_DATABASE_URL` | `portfolio_test_runner` → `127.0.0.1:5432/portfolio_test`, отдельный пароль |
| `TEST_DATABASE_CONFIRM` | `portfolio_test` |
| `NUXT_SESSION_PASSWORD`, `DATA_HMAC_SECRET` | Независимые секреты; существующий пригодный секрет сессии сохранён |
| `APP_ENV`, `APP_BASE_URL` | `development`, `http://127.0.0.1:3000` |
| `TELEGRAM_NOTIFICATION_MODE` | `mock`, настоящий Telegram не вызывается |
| `ALLOW_LOCAL_TEST_LEADS` | `true` |
| `LEAD_COLLECTION_ENABLED` | Пока `false`; включится проверенной командой ниже |
| `OPERATOR_READINESS_CONFIRMED`, `DATA_RESIDENCY_CONFIRMED` | Оба `false`, production gate закрыт |
| `LEAD_RETENTION_DAYS`, `AUDIT_RETENTION_DAYS` | Локальные тестовые сроки 30 и 90 дней |
| `PG_DUMP_PATH`, `PG_RESTORE_PATH` | Полные пути установленного PostgreSQL 18 в `C:/Program Files/PostgreSQL/18/bin/` |

Остальные параметры worker используют значения по умолчанию из конфигурации (`NOTIFICATION_MAX_ATTEMPTS=5`); токен и chat ID не нужны. Миграции в development/test автоматически публикуют тестовую версию документа из `shared/legal.ts`.

После SQL 01–07 откройте обычный PowerShell:

```powershell
Set-Location 'D:\apps_codex\my-portfolio-new'
npm run db:diagnose:local
```

Диагностика делает **настоящие три подключения**, сверяет current_user/current_database, отсутствие административных флагов и изоляцию test; пароли не печатает. До миграций таблицы ещё отсутствуют — это ожидаемо. При любой ошибке остановитесь перед миграциями; не сбрасывайте `postgres` и не меняйте pg_hba.conf. Старый `db:setup:local` для этого маршрута запускать не нужно.

## 8. Миграции и права приложения

После успешной диагностики, последовательно в PowerShell:

```powershell
npm run db:migrate
npm run db:migrate -- --test
```

Первая команда использует `MIGRATION_DATABASE_URL`; вторая — только `TEST_DATABASE_URL` с проверкой `TEST_DATABASE_CONFIRM`. Применяются существующие миграции из `drizzle`, без принудительной синхронизации/очистки. В каждой базе ожидаются 13 таблиц public и служебная схема журнала Drizzle.

Затем вернитесь в Query Tool **portfolio_dev** и выполните **08-dev-after-migrations.sql**. В portfolio_test этот блок не выполняйте:

```sql
-- Только portfolio_dev, ПОСЛЕ миграций.
DO $$ BEGIN IF current_database() <> 'portfolio_dev' THEN RAISE EXCEPTION 'Нужна база portfolio_dev'; END IF; END $$;
-- Выполнить владельцем portfolio_dev после миграций.
GRANT USAGE ON SCHEMA public TO portfolio_app;
REVOKE ALL ON audit_logs, lead_events, consent_versions, users FROM portfolio_app;
GRANT SELECT, INSERT ON audit_logs, lead_events TO portfolio_app;
GRANT SELECT ON consent_versions, users TO portfolio_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, leads, lead_notes, consents, idempotency_keys, notification_outbox, notification_settings, privacy_requests, rate_limits TO portfolio_app;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM portfolio_app;
GRANT USAGE, SELECT ON SEQUENCE lead_number_seq TO portfolio_app;
GRANT UPDATE (session_version, updated_at) ON users TO portfolio_app;
-- Роль приложения не владеет таблицами и не может выполнять DDL.
```

Эквивалент блоку 08 — `npm run db:permissions` в PowerShell под migrator из `.env`. Выберите один способ. После будущих миграций снова выдавайте только явные права этим скриптом, не общие права на все будущие объекты.

Проверьте итог и включите только локальный приём:

```powershell
npm run db:diagnose:local -- --enable-local
```

Команда требует все 13 таблиц в обеих базах, сверяет ограниченные права приложения/sequence и отсутствие перекрёстного CONNECT, затем безопасно меняет только локальные флаги приёма. Telegram остаётся mock, production readiness false. Отчёт без секретов: `.data/local-postgres-diagnostics.json`.

## 9. Администратор приложения и запуск

```powershell
npm run admin:create
npm run dev
```

`admin:create` — существующий интерактивный CLI под migrator. Выберите логин и **отдельный пароль кабинета** 14–256 символов, введите его дважды в скрытых запросах. Это не пароль PostgreSQL. CLI сохраняет только scrypt-хеш; стандартного логина/пароля нет. Повторять создание одного логина не нужно.

Сайт: <http://127.0.0.1:3000/>. Вход администратора: <http://127.0.0.1:3000/admin/login>. Во втором PowerShell из того же каталога:

```powershell
npm run worker:notifications
```

Для одиночной обработки вместо постоянного процесса: `npm run worker:notifications -- --once`. Используйте только синтетические контакты, например `sample@example.test`. Worker с mock не отправляет внешние сообщения. Завершение dev/worker: Ctrl+C в их терминалах.

## 10. Продолжение интеграции и E2E

После подтверждения выполнения SQL, миграций и диагностики последовательно:

```powershell
npm run test:integration
npm run test:e2e
npm test
npm run typecheck
npm run lint
npm run build
```

`test:integration` выполняет ранее пропущенные 17 настоящих PostgreSQL-сценариев. Полный E2E сам поднимает сервер на `127.0.0.1:3112`, использует отдельного временного администратора и только `portfolio_test`, проверяет формы, все ветки квиза, сохранение, outbox, отдельный mock-worker и кабинет на трёх ширинах. Не запускайте DB-наборы одновременно в одной test-базе. `npm test` теперь читает `.env`: пока SQL не выполнен и URL лишь подготовлены, эта команда не должна считаться способом проверки без БД; для независимых проверок есть `npm run test:unit`.

Дальше остаются фактические сценарии privacy/очистки, недоступности worker и backup/restore по [testing.md](testing.md) и [backup-and-restore.md](backup-and-restore.md). Восстановление проверяется только в отдельно согласованной пустой проектной базе, не поверх `portfolio_dev`, `portfolio_test` или существующей `test`. Отдельная restore-база в этом SQL-комплекте не создаётся.

Текущий статус, включая невыполненные проверки: [LOCAL_INTEGRATION_REPORT.md](LOCAL_INTEGRATION_REPORT.md). После выполнения SQL сообщите только результат/этап остановки и безопасный текст ошибки без паролей, URL и SCRAM-значений. Создание БД и реальные DB-тесты до этого не считаются завершёнными.
