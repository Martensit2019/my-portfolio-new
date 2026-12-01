# Будущее развёртывание

Сейчас приложение не публиковалось, VPS/домен не арендовались и DNS не менялись. Локальная разработка — без Docker. Для production сначала выполнить production-checklist.md и проверку актуальных зависимостей/правовых условий на дату запуска.

## A. Нативный российский VPS

Поддерживаемый Linux, Node с учётом engines проекта (24.15+ или 26+), закрытый PostgreSQL, Nginx, HTTPS и отдельный пользователь службы. Ресурсы подобрать по фактической нагрузке; практический старт для небольшого сайта — 2 CPU / 4 GB RAM и SSD с местом под БД и backup, с отдельным запасом для сборки. Это ориентир для планирования, не гарантия производительности.

1. Подготовить PostgreSQL и отдельные production роли по модели docs/database.md. Порт 5432 закрыт снаружи. Сетевой доступ к удалённой БД — по закрытой сети/TLS с проверкой сертификата, не sslmode с отключением проверки ради удобства.
2. Развернуть исходники, `npm ci`, проверки, `npm run build`; либо перенести всю проверенную .output с совместимой ОС. Для worker нужны scripts/server/shared и production-зависимости, включая tsx. Не копируйте Windows node_modules на Linux.
3. Сделать backup, разово выполнить миграции под мигратором, применить app-permissions, опубликовать проверенное согласие, создать администратора. Для CLI выдавать credentials мигратора только отдельному процессу. HTTP-сервису MIGRATION_DATABASE_URL не нужен.
4. Защитить `/etc/portfolio/app.env`, worker.env, maintenance.env правами 0600. APP_ENV=production, APP_BASE_URL — фактический HTTPS origin, независимые секреты, реальные сроки, локальный режим false. Приём пока false.
5. Адаптировать существующий deploy/portfolio.service для приложения и новый notification-worker.service для worker; задать фактические Node, пользователя и WorkingDirectory. В app unit добавить APP_ENV=production и отдельный app.env. Приложение слушает 127.0.0.1, worker не открывает порт.
6. Использовать **deploy/nginx-backend.conf.template**, заменив YOUR_DOMAIN. Старый deploy/nginx.conf относится к прежнему HTTP endpoint и оставлен как исторический пример, не используйте его для нового production backend. Новый шаблон закрывает логи API/кабинета, не пишет query/тела/контакты, ограничивает login и приём, перезаписывает proxy headers. TRUSTED_PROXY_IPS — только фактический непосредственный peer (обычно 127.0.0.1, при необходимости ::1). Проверить `nginx -t` перед reload.
7. Настроить A/AAAA только для реально работающих адресов, сохранить почтовые MX/TXT, выпустить сертификат для фактического домена, проверить HTTPS/автопродление. HSTS включать после проверки, не для локального HTTP. Канонический origin сайта и APP_BASE_URL должны быть согласованы.
8. Настроить backup, шифрование, восстановление, erasure ledger, maintenance timer и мониторинг процесса/очереди. Проверить synthetic end-to-end. Только затем включать collection и отдельно индексацию.

Обновление: backup → новый каталог релиза → зависимости/сборка/проверки → один процесс миграций → проверка прав и совместимости → переключение current → рестарт app/worker → synthetic health/формы. При ошибке откатить приложение к совместимой версии; схему не откатывать разрушительным SQL вслепую. Изменения БД сначала проектировать обратно совместимыми, восстановление — в отдельную базу с последующим контролируемым переключением.

## B. Контейнеры на будущем российском VPS

deploy/Dockerfile содержит build, app и worker stages. App и worker работают непривилегированным пользователем, без Docker socket, с read-only root и tmpfs /tmp. deploy/compose.production.yml использует отдельные закрытые env-файлы и внешний PostgreSQL в РФ; БД не нужна внутри контейнера. Данные PostgreSQL и backup сохраняются вне эфемерных контейнеров средствами выбранного сервера БД. Если позднее выбран контейнер PostgreSQL, отдельно настроить named volume, права, backup и закрытую сеть, не публиковать 5432.

```sh
# Только на подготовленном сервере, не обязательный шаг текущей разработки.
export PORTFOLIO_APP_ENV_FILE=/etc/portfolio/app.env
export PORTFOLIO_WORKER_ENV_FILE=/etc/portfolio/worker.env
docker compose -f deploy/compose.production.yml build
# Одноразовая миграция отдельным доверенным процессом с MIGRATION_DATABASE_URL.
# Не передавать мигратора постоянно app/worker.
docker compose -f deploy/compose.production.yml up -d
```

Nginx/TLS остаётся перед портом 127.0.0.1:3000. Healthcheck app проверяет только liveness; недоступность Telegram не делает его нездоровым. Worker должен контролироваться по живости процесса, журналам безопасных кодов и queue status, а не healthcheck Telegram при каждом запросе. Образы надо собрать и проверить на целевой Linux-платформе. В этой работе Docker отсутствует/не использовался, Dockerfile и compose **не проверены запуском**.

## Учения восстановления

Локальный restore, сравнение snapshot, реальные запреты прав, приложение, инвалидирование сессий, отключение старого outbox и идемпотентный privacy replay подтверждены: [BACKUP_RESTORE_REPORT.md](BACKUP_RESTORE_REPORT.md). Это не подтверждает production-шифрование или инфраструктуру. Перед VPS нужны проверка age-цикла, актуальный ledger до открытия сервиса, ключи отдельно, расписание/мониторинг/ротация и измеренные цели RPO/RTO. backup.service/timer остаются неустановленными шаблонами.

## Подготовленный Telegram transport

Локально проверены отдельный служебный бот и реальные форма/квиз через outbox, основной режим после учения mock. На будущем сервере private token/chat выдавать только закрытому окружению worker, не клиенту. Перед постоянным real проверить getMe/webhook, recipient и накопленную очередь; неизвестные старые задачи не отправлять автоматически. Установить отдельную службу, ограниченные повторы и мониторинг failed/возраста pending. Обязательно учитывать возможный дубль после сетевой неопределённости; exactly-once не гарантируется. Процедуры ротации/блокировки/смены профессионального получателя — [telegram-setup.md](telegram-setup.md), локальные доказательства — [TELEGRAM_INTEGRATION_REPORT.md](TELEGRAM_INTEGRATION_REPORT.md). Публикация в этом этапе не выполнялась.

## Юридический барьер этапа 6

До публикации — [PRODUCTION_LEGAL_CHECKLIST](legal/PRODUCTION_LEGAL_CHECKLIST.md) и [ISPDN_SECURITY_REQUIREMENTS](legal/ISPDN_SECURITY_REQUIREMENTS.md). Домен/ЦОД не подтверждены. Выключенная форма не отменяет обработки IP/логов публичного сервера. Флаги readiness — подтверждения владельца, не автоматические доказательства исполнения закона. Метрика имеет отдельный выключенный flag; не включать её вместе с деплоем без разрешения.

## Уточнение этапа 7

Детальные текущие требования: PRODUCTION_INFRASTRUCTURE_REQUIREMENTS.md; допуск: PRODUCTION_READINESS_REPORT.md. /api/health — liveness; /api/health/ready проверяет только PostgreSQL и возвращает no-store 200/503 без деталей. Это не юридическая readiness. В Nginx template dependency endpoint ограничен loopback, добавлена gzip; в app systemd template SIGTERM/TimeoutStopSec/UMask. Шаблоны не установлены и требуют фактической Linux-проверки. Нехешированные fonts больше не имеют year immutable. Публичный HTML не инициирует speculative prefetch административного layout.
