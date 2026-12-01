# Требования к будущему production VPS

Этап 7, 30.11.2026. Это требования и шаблоны для этапа 8. VPS, домен, DNS и TLS не приобретались и не настраивались. Production readiness=false. Linux/systemd, без обязательного Docker.

## Размещение и исходный размер

Все основные данные, PostgreSQL, журналы, backup, DR-копии и доступ обслуживающих лиц должны соответствовать утверждённой владельцем схеме размещения в РФ. Подтверждение — договор, адреса ЦОД и фактическое размещение всех копий; одной геолокации IP недостаточно. Провайдера выбирает владелец.

Стартовый ориентир для небольшого портфолио: 2 vCPU, 4 GB RAM, 30–40 GB SSD и отдельное резервное хранилище. Это оценка для планирования, не измеренная потребность VPS. Сборку предпочтительно выполнять отдельно; при сборке на сервере измерить пиковую память и зарезервировать дополнительное место под release, предыдущий release, БД, WAL и журналы. Уточнить размер после теста целевой среды. Не увеличивать max_connections без расчёта памяти.

## Схема и программное обеспечение

Интернет → HTTPS Nginx → Nitro node-server на loopback → PostgreSQL. Отдельные systemd-службы worker и регламентных CLI; миграции отдельным процессом с отдельными credentials. PostgreSQL не слушает публичный интерфейс; 5432 запрещён снаружи. При отдельном DB-хосте требуется защищённый private канал и проверяемый TLS, а не sslmode с отключённой проверкой сертификата. Nginx обслуживает архивные демо через приложение, чтобы сохранить sandbox CSP; при прямой отдаче статики сначала воспроизвести все заголовки из shared/utils/archive-policy.ts.

Использовать поддерживаемую Linux LTS, Node 24.15+ поддерживаемой ветки или совместимую 26+, PostgreSQL совместимой 18.x с актуальными исправлениями безопасности. Локально проверялась 18.1; перенос на выбранный patch требует проверки backup/restore. Nuxt 4.6.4, Nitro 2.13.6; зависимости ставить по package-lock.json через npm ci. Автоматический major-upgrade в deploy не выполнять.

## Изоляция, secrets и сеть

- Отдельный системный пользователь portfolio без root; владельцы releases, доступные каталоги и права на секреты заданы явно. Закрытые env-файлы 0600; UMask=0077. Секреты не передавать аргументами процесса, не хранить в Git и public.
- Отдельные app, worker, migrator и backup окружения. App не получает MIGRATION_DATABASE_URL. Token/chat — только worker при последующем разрешении real; mock/disabled до этого.
- SSH только с ключами и ограничением администрирования. Входящие порты: 80/443 и согласованный SSH; PostgreSQL и Node закрыты. Не копировать wildcard-настройки локального общего PostgreSQL на VPS.
- Nginx перезаписывает X-Real-IP/X-Forwarded-For/X-Forwarded-Proto; TRUSTED_PROXY_IPS содержит только реальный peer reverse proxy. Извне Node недоступен. Лимиты тела/времени и login/lead запросов проверяются фактически.
- Административные API, сессии, формы и exports: no-store, без proxy cache, без содержимого/контактов/Cookie/Authorization в журналах. Не публиковать .data, docs, test-results, .env, backup и source maps серверной сборки.

## Конфигурация приложения

В deploy/portfolio.service, deploy/notification-worker.service, deploy/maintenance.* и deploy/nginx-backend.conf.template находятся **не установленные шаблоны**. Путь /srv/portfolio/current и YOUR_DOMAIN — предлагаемые значения, не сведения о существующем сервере. Перед установкой согласовать пользователя, пути, сертификаты и env-файлы; выполнить nginx -t и systemd-analyze verify на выбранной ОС.

Nuxt production не читает .env автоматически: окружение передаёт systemd. NODE_ENV=production и APP_ENV=production. APP_BASE_URL, ADMIN_BASE_URL и NUXT_PUBLIC_SITE_URL должны соответствовать подтверждённому HTTPS origin. Сначала NUXT_PUBLIC_SITE_INDEXABLE=false, LEAD_COLLECTION_ENABLED=false, TELEGRAM_NOTIFICATION_MODE=mock, NUXT_PUBLIC_ANALYTICS_ENABLED=false. Флаги OPERATOR_READINESS_CONFIRMED и DATA_RESIDENCY_CONFIRMED остаются false до доказанного выполнения условий. Не копировать локальный ALLOW_LOCAL_TEST_LEADS=true как разрешение production-приёма.

Пул pg: max=8 на процесс, connect timeout=5 s, idle timeout=30 s, statement timeout=15 s. Учесть сумму app workers + notification workers + CLI + backup + служебный резерв; начать с одного HTTP-процесса и одного worker. Масштабировать по measured waitingCount, latency и использованию памяти. Пул не создаётся на каждый HTTP-запрос; Nitro close-hook закрывает его при штатном останове.

## HTTPS, компрессия и cache

Проверить сертификат, цепочку, автоматическое продление и HTTP→HTTPS. HSTS включить после проверки HTTPS; includeSubDomains/preload отдельно не разрешены автоматически. В шаблоне включена gzip для подходящих типов; фактический Content-Encoding, Vary и размеры проверить после установки. Brotli опционален. Наличие локальных .br/.gz не доказывает работу будущего proxy.

Хешированные /_nuxt/*: immutable/year. Нехешированные изображения и fonts: ограниченный срок с проверкой обновлений. Не кешировать защищённые ответы и HTML с cookie как общий публичный объект. Не включать публичный SSR cache без отдельного анализа вариаций темы/cookie.

## Backup, restore и эксплуатация

До допуска реальных данных: age encrypt/decrypt, хранение ключей отдельно, отдельное хранилище РФ, расписание, ротация, мониторинг ошибок, успешное восстановление в отдельную разрешённую цель. SHA-256 и локальный незашифрованный dump не заменяют шифрование. RPO/RTO выбирает владелец после измерений; цифры в этом отчёте не назначаются. Проверить manifest/ACL/sequences/constraints/consent trigger, инвалидирование сессий и отключение старой очереди, privacy replay и повторное уничтожение. Существующую restore-базу не использовать как свободную цель.

Мониторинг: GET /api/health — liveness; GET /api/health/ready — проверка зависимости PostgreSQL без диагностических подробностей, no-store, 503 при недоступности. Второй endpoint в шаблоне Nginx ограничен loopback. Это эксплуатационная готовность зависимости, не юридическая readiness. Проверять restart/stop, SIGTERM, worker lag, failed/pending/lease, disk/WAL, backup age, TLS expiry, свободные connections, 5xx и latency. Не делать Telegram доступность условием сохранения заявки или HTTP health.

Ротация журналов с утверждёнными сроками, обновления ОС/Node/PG, ограниченный доступ, восстановление и rollback release обязательны. SIGTERM/30 s в app-шаблоне проверить на Linux: Windows завершение дочернего процесса не доказывает Unix graceful shutdown. Worker завершает текущую bounded-операцию, закрывает pool; no exactly-once обещаний.

## Критерий передачи в эксплуатацию

На выбранной среде повторить npm ci, тесты, integration/E2E с отдельной test-БД, build/start, HTTP/SEO/headers, авторизацию/logout/CSRF, отсутствие внешних запросов без разрешения, сетевую изоляцию PostgreSQL, backup/restore/replay, нагрузку и мониторинг. Утверждённые реквизиты, документы, права на материалы, основания/сроки и необходимые уведомления — отдельный допуск владельца. После него выполнить выпуск и последующую HTTP-проверку; этот этап ничего не публикует.
