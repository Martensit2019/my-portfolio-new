# PostgreSQL и миграции

Проверены PostgreSQL 18.1, TCP 127.0.0.1:5432 и все три настоящих подключения к portfolio_dev/portfolio_test. Базы и роли созданы, миграции применены; диагностика подтвердила в каждой базе 13 таблиц, 33 индекса и 11 FK. Используется стандартный DATABASE_URL, без привязки к Windows, Docker или провайдеру. Рабочие запросы выполняются через pg Pool (до 8 подключений, connect timeout 5 с, statement timeout 15 с) и Drizzle ORM, с параметрами; время — timestamptz / UTC.

| Таблица | Назначение и связи |
|---|---|
| users | Администратор, scrypt hash, активность, роль admin, session_version; login unique |
| sessions | SHA-256 случайного токена, FK user, срок и версия сессии; token_hash unique |
| leads | UUID, public_number из последовательности, источник / форма, один выбранный контакт, задача, структурированный quiz JSONB, разрешённые UTM, статусы, основание и retention |
| consent_versions | Уникальная версия документа, полный неизменяемый снимок, SHA-256, effective_from, test flag; не более одной активной версии для типа |
| consents | FK lead и consent_version, цель, способ и форма получения, серверное время, отзыв |
| lead_events | FK lead и actor, тип события, только разрешённые технические изменения статусов/приоритетов |
| lead_notes | FK lead и author, текст, даты создания / изменения |
| idempotency_keys | UUID ключ, HMAC payload, FK lead, expiry; без полного payload |
| notification_outbox | Общая задача без связи с клиентом, status, attempts, next_attempt, lease token / срок, безопасный error code |
| notification_settings | Один серверный переключатель паузы уведомлений |
| privacy_requests | FK lead (SET NULL при уничтожении), тип запроса, проверка личности / оснований, статус и actor |
| audit_logs | Actor, действие, UUID цели, дата; без контактов, текстов и прежних значений |
| rate_limits | HMAC сетевого адреса или login для ограничения попыток, счётчик и reset_at |

Имя необязательно. Телефон, email, username и MAX не дублируются в отдельных колонках: текущая форма собирает только один контакт; он хранится в contact с preferred_contact_method. Бюджет, валюта и deadline не собираются, поскольку в существующей форме и квизе их нет. При расширении формы добавить миграцию и строгую схему; денежные поля должны быть numeric или целым числом минимальных единиц, не float.

UUID основных сущностей и уникальный номер заявки не служат средствами авторизации. FK, CHECK статусов/источников/приоритетов/оснований, уникальные ограничения и индексы описаны в server/db/schema.ts. Индексы: создание и статус/создание, источник, услуга, приоритет, retention, expiry сессий/идемпотентности/rate limit, lead/date истории, lead заметок/согласий, status/next_attempt очереди. Поиск с ilike параметризован и экранирует %, _ и backslash; пагинация на сервере, 10/25/50 строк. Для крупной БД потребуется измерение плана и индексы поиска.

Миграции Drizzle: 0000 — схема из 13 таблиц и последовательность; 0001 — PostgreSQL-триггер неизменяемости текста, версии, дат и SHA-256 документа. SHA-256 проверяется SQL-функцией sha256(bytea), расширение pgcrypto не требуется. Смена is_active разрешена. Генерация: `npm run db:generate`, применение: `npm run db:migrate`; push / force sync не используются. Миграция сериализуется advisory lock, не запускается из HTTP или старта Nuxt.

Для текущего компьютера выбран [маршрут pgAdmin Query Tool](pgadmin-local-setup.md) через уже авторизованное подключение; `npm run db:prepare:pgadmin` только подготавливает восемь SQL-файлов и согласованный защищённый .env, не соединяется с сервером. Альтернативы при известном административном пароле: `npm run db:setup:local` или psql scripts/sql/bootstrap.sql (его метакоманды в Query Tool не работают). Минимальные права приложения — scripts/sql/app-permissions.sql (`npm run db:permissions`). Перед созданием проверяются все пять имён. Существующие объекты должны иметь project marker и ожидаемого владельца/безопасные role flags; неизвестные объекты не присваиваются проекту. Нет DROP / TRUNCATE, ротации существующих паролей или изменений pg_hba.conf. В pgAdmin-комплекте SQL содержит только SCRAM verifiers новых ролей, открытые пароли — только в защищённом .env; существующий пароль postgres вообще не используется.

Default privileges больше не выдают автоматическую запись будущим таблицам и последовательностям. После миграций выдаётся конкретный список DML-прав; audit/history — только SELECT/INSERT, consent_versions — SELECT, users — SELECT и UPDATE только session_version/updated_at, lead_number_seq — USAGE/SELECT. Приложение не владеет схемой, не может менять/удалять аудит и историю, публиковать документы, создавать пользователей, выполнять DDL или TRUNCATE. CONNECT development/test разграничен; новые роли не суперпользователи и не имеют CREATEDB/CREATEROLE/REPLICATION/BYPASSRLS. Посторонние базы и их политики PUBLIC не изменяются; состояние их данных не сканируется.

Публикация документов, admin:create и регламент очистки старого аудита используют MIGRATION_DATABASE_URL, не обычную роль приложения. Production-секрет migrator не должен находиться в окружении HTTP-процесса; выдавайте его только разовым CLI-командам и обслуживанию. Диагностика фактических подключений и прав: `npm run db:diagnose:local`. Раздельная миграция test: `npm run db:migrate -- --test`.

Основания решений: [PostgreSQL 18 — privileges](https://www.postgresql.org/docs/18/ddl-priv.html), [default privileges](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html), [CREATE DATABASE вне транзакции](https://www.postgresql.org/docs/18/sql-createdatabase.html), [SCRAM-SHA-256](https://www.postgresql.org/docs/18/sasl-authentication.html). Сверка проводилась по установленной версии 18, а не документации current другой major-версии.

Development и test изолированы. Test runner проверяет суффикс *_test, точное подтверждение и отличие имени базы от DATABASE_URL даже при разных host-алиасах. PostgreSQL-тесты добавляют синтетические данные и удаляют записи своего набора; не используйте общую тестовую БД одновременно из нескольких тестовых запусков. Проверка реального применения миграций остаётся обязательной после настройки подключений.

## Подтверждённое восстановление

30.11.2026 исходный архив восстановлен в portfolio_restore_test_b058408797, owned by portfolio_restore_owner_b058408797. Отдельная portfolio_restore_app_b058408797 имеет явные ограниченные права; dev/test CONNECT обеим временным ролям запрещён. Полный snapshot manifest совпал до acceptance. FK/CHECK/UNIQUE и неизменяемый consent trigger проверены реальными ошибками/ROLLBACK, обе последовательности работают. Временные роли не имеют административных флагов; основные роли/ACL не менялись. См. [BACKUP_RESTORE_REPORT.md](BACKUP_RESTORE_REPORT.md).

## Этап 7

Schema/migrations/ACL не изменены. Privacy overview теперь использует независимые bounded pages и полные aggregate counts; тесты охватывают >100 записей. Пул закрывается Nitro close-hook; CLI/worker по-прежнему закрывают собственный pool в finally. Read-only catalog/EXPLAIN и ограниченные measurements — .data/final-technical-audit/database.json. Wildcard listeners не равнозначны доказанному доступу из интернета; effective firewall/pg_hba требуют отдельной проверки без расширения прав app.
