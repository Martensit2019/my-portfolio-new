# Локальное тестирование

Все данные синтетические, Telegram только mock/подставной transport. Существующий PostgreSQL, без Docker и внешней БД. Перед интеграционными проверками выполнить local-development.md: setup → development migrations → permissions → test migrations → diagnostics. Ненастроенное подключение — ограничение проверки, а не её успешный результат.

```powershell
Set-Location 'D:\apps_codex\my-portfolio-new'
npm test
npm run test:integration
npm run test:e2e
npm run typecheck
npm run lint
npm run build
npm audit
```

`npm test`: unit/контрактные тесты и PostgreSQL-набор, если TEST_DATABASE_URL настроен. Команда явно загружает локальный .env средствами Node, поскольку сам Vitest этого не делает. Без URL PostgreSQL-набор отмечается skipped. `test:integration` также загружает .env и **отказывает**, если тестовая база не настроена или небезопасна. Подключение должно вести в отдельную *_test, TEST_DATABASE_CONFIRM совпадать с именем, имя отличаться от основной БД даже при host-алиасах.

PostgreSQL-набор выполняет настоящие миграции, 17 сценариев транзакций, конкурентной идемпотентности, rollback outbox, неизменяемости документа, атомарного rate limit, lease/retry/mock worker, входа/отзыва/сроков/активности сессий, поиска/заметок/статусов и уничтожения связанных записей. Очистка касается синтетических UUID набора и задач из выделенного временного интервала в подтверждённой test-базе. Не запускайте разные наборы параллельно в этой БД. Нет DROP DATABASE, DROP SCHEMA, TRUNCATE. Временный trigger для проверки rollback удаляется в finally; при аварийном завершении процесса проверьте его остаток только в test-базе перед повтором.

Полный E2E запускает собственный Nuxt dev на 127.0.0.1:3112 и временного администратора только в test-базе. Контакты example.test, пароли случайные в памяти, no real Telegram. Проверяются формы всех публичных контактных страниц, пять веток квиза, consent/outbox, отдельный CLI worker, вход/статус/приоритет/заметка/история, POST-поиск с CSRF, отказ неверного CSRF и logout/401; desktop/tablet/mobile. Между независимыми отправками очищается только rate bucket данного случайного test-run secret; защита API не отключается. Проверка реального атомарного лимита остаётся отдельным PostgreSQL-тестом.

Без базы доступны:

```powershell
# Терминал 1
npm run dev -- --port 3101 --no-fork
# Терминал 2
npm run test:e2e -- --smoke
```

Smoke проверяет загрузку, клиентские ошибки, неотмеченное согласие, закрытый API, отсутствие Метрики/переполнения и admin в sitemap. **Он не подтверждает сохранение или успешную DB-авторизацию.** `node scripts/backend/admin-ui-check.mjs` использует явные Playwright fixtures только для проверки экранов на трёх ширинах. Эти данные не входят в production-приложение.

`scripts/security-check.mjs` рассчитан на production-сборку: проверка виртуального Host в dev может получить отказ Vite раньше Nitro. Не ослабляйте assertion; запускайте проверку на собранном локальном сервере:

```powershell
$env:HOST='127.0.0.1'; $env:PORT='3101'
npm exec -- node --env-file-if-exists=.env .output/server/index.mjs
# В другом терминале:
$env:TEST_BASE_URL='http://127.0.0.1:3101'
npm run test:security
```

Отчёты и изображения находятся в test-results, служебные QA-сборки — в .data; они исключены из Git. Копии БД — только .data/backups или закрытый каталог оператора, без внешних загрузок. Backup/restore проверяется только после настройки настоящих БД, в отдельной пустой restore-базе, не поверх development. Текущие фактические результаты: [LOCAL_INTEGRATION_REPORT.md](LOCAL_INTEGRATION_REPORT.md).

## Проверка административного UI после этапа 5

Запускайте npm run test:admin-ui на настроенной portfolio_test последовательно с прочими DB/Nuxt-проверками. Это отдельный настоящий browser+PostgreSQL сценарий: seed только собственных записей, вход, операции, темы/ширины/axe, снимки, затем cleanup записанных UUID. Явные fixtures применяются только для состояний задержки/сбоя сети; legacy admin-ui-check.mjs остаётся отдельной fixture-проверкой и не подтверждает реальное сохранение. Результаты и ledger находятся в игнорируемой .data/admin-ui-qa. Итог: [ADMIN_UI_REFACTOR_REPORT.md](ADMIN_UI_REFACTOR_REPORT.md).


## Этап 7: воспроизводимый локальный аудит

Результаты и ограничения — FINAL_TECHNICAL_AUDIT_REPORT.md. npm run audit:checks -- after последовательно запускает полный test/integration/typecheck/lint/build с изолированным Nuxt buildDir; npm run audit:qa проверяет собственные loopback preview с тестовой БД, полные E2E/admin и публичные браузерные сценарии. npm run audit:web -- after выполняет SSR/network/bundle и Lighthouse 5×2×2. npm run audit:inventory и npm run audit:database дают локальные inventories/read-only планы. Отдельная controlled-origin проверка: node scripts/final-audit-indexing.mjs после build; она не обращается к DNS/поисковикам.

Не запускать DB suites параллельно на portfolio_test. Для Lighthouse сначала завершить другие QA/сборки; сохранять одинаковые profile и build mode. baseline этой сессии уже сохранён до исправлений: повтор команды baseline на новом коде не восстановит прежнюю реализацию и перезапишет доказательства. До нового аудита архивировать .data/final-technical-audit отдельно; не выполнять rollback пользовательского checkout ради повторения baseline. Команда node scripts/final-audit-report.mjs формирует отчёты из завершённых измерений, не создаёт фиктивных результатов.
