# Telegram Business — технический отчёт

Дата: 01.12.2026 (Москва). Репозиторий: `D:\apps_codex\my-portfolio-new`. Проверки выполнялись локально; production deploy/push, изменение Telegram-аккаунта и отправка реальных сообщений не выполнялись.

## 1. Executive Summary

Внедрены десять утверждённых бизнес-ссылок, типизированный API и переиспользуемый TelegramLink. Все обнаруженные публичные обращения к владельцу используют рабочие бизнес-ссылки; Person.sameAs — публичный рабочий профиль. Фактически используются четыре источника; шесть сохранены для будущих прямых CTA. Существующие кнопки форм, меню, Hero и услуг сохранены. Выявленная передача реквизитов заявок существующим служебным ботом ограничена фиксированным уведомлением. Техническая интеграция проверена локально; готовность production зависит от действий владельца, внешней проверки Telegram, организационных условий и устранения известной уязвимости зависимостей.

## 2. Первоначальное состояние

Стек по package/lock/build: Nuxt 4.6.4, Vue 3.5.46, TypeScript ^5.9.3, Vitest фактически 4.1.12, Playwright, npm/package-lock.json v3. SSR публичных страниц, отдельная CSR-админка, PostgreSQL/Drizzle, очередь уведомлений, защищённый приём форм, immutable версии согласий и opt-in Метрика уже существовали. Новых зависимостей не добавлено.

Git изначально содержал много изменённых и неотслеживаемых файлов, включая backend, дизайн, юридические материалы и тесты. Они не откатывались и не добавлялись в индекс. Исходная сводка сохранена в `test-results/telegram-business/baseline-diff-stat.txt`; общий git diff не равен изменениям этого задания.

Аудированы package/lock, Nuxt/runtime config, layout/app, страницы и данные, контактные компоненты, квиз/форма, аналитика и её plugin, SEO/JSON-LD, server routes/services/headers, shared schemas/legal/config, тесты, scripts, public/демонстрации, архитектурные и юридические документы. Отдельных stores/content/app.config в текущей структуре для этой интеграции не требуется. Поиск по tracked-файлам контактных выражений дал 50 файлов; итоговый расширенный поиск охватил 264 активных текстовых файла плюс сборку. Инвентарь без секретных значений — `source-audit.json`.

### Исходная карта

| Файл / компонент | Страница | Было | Назначение → новый источник | Риск и мера |
|---|---|---|---|---|
| app/data/site.ts | Все | site.telegram = https://t.me/SpichakAndrey | Общий старый контакт → типизированная конфигурация | Все потребители мигрированы вместе |
| app/pages/index.vue | / | site.telegram в FAQ | Общий вопрос → general | Квиз/Hero не менять |
| app/pages/index.vue | / | site.telegram в Person.sameAs | Идентичность → profileUrl | Не использовать бизнес-ссылку в sameAs |
| app/pages/contacts.vue | /contacts | site.telegram, видимый @SpichakAndrey | Прямой контакт → contacts | Сохранить каналы email/телефон |
| app/components/SiteFooter.vue | Все публичные | site.telegram | Подвал → footer | Один источник на любой странице |
| app/components/ContactOptions.vue | Общий ContactSection / форма | site.telegram | Альтернатива форме → contacts | Не подменять внутренние CTA |
| app/components/ContactOptions.vue | Квиз после открытия контактной формы | site.telegram | Альтернатива квизу → quiz | Квиз выше page/service source |
| app/components/LeadForm.vue | Ошибка формы / квиза | site.telegram | Ошибка → contacts / quiz | Значения полей остаются в форме |
| server/services/telegram.ts | Worker | Номер/дата/услуга/источник, UUID в кнопке | Служебное уведомление → фиксированный текст | Устранена передача реквизитов |

Не найдено прямых Telegram CTA в Header/мобильном меню, главном Hero, Hero услуг, специальных CTA услуг/кейсов. Они открывают форму или внутренние страницы. Блога нет. Ссылки на реальные проекты/GitHub, административные контакты клиентов и опциональный бот не заменялись. В активном public старого контакта владельца не обнаружено.

## 3. Реализованная архитектура

`app/data/site.ts` содержит TELEGRAM_BUSINESS_LINKS, TelegramSource, TELEGRAM_PROFILE, site.telegram и getTelegramBusinessLink с default general. Типизированная функция не принимает внешний ввод; runtime fallback для внешнего источника сейчас не реализуется за ненадобностью. Нет any, URL из query, window.location или полей заявки.

`TelegramLink.vue`: обычный anchor, слот/default текст, опциональная иконка, HTML styling/a11y attrs, фиксированные href/target/rel/referrerpolicy; попытки подменить навигацию/добавить ping или старое событие отсекаются. ContactOptions передаёт contacts или quiz, LeadForm — источник соответствующей формы. Никакой автоматической классификации маршрутов.

## 4. Изменённые файлы

Перечень относится именно к этому заданию, включая файлы, которые уже были untracked до него.

| Путь | Изменение |
|---|---|
| app/data/site.ts | 10 URL, тип источника, рабочий профиль, getter, структура контактов |
| app/components/TelegramLink.vue | Новый безопасный общий anchor с аналитикой |
| app/composables/useAnalytics.ts | trackTelegram: только source, прежние consent/config/active guards |
| app/components/ContactOptions.vue | Новый компонент, типизированный telegramSource, приоритет quiz |
| app/components/SiteFooter.vue | Явный footer |
| app/components/LeadForm.vue | contacts/quiz в ошибке, явный пробел перед ссылкой |
| app/pages/index.vue | general в FAQ, profileUrl в sameAs |
| app/pages/contacts.vue | contacts, рабочий displayUsername |
| app/pages/privacy.vue | Минимальный раздел самостоятельного обращения через Telegram |
| server/services/telegram.ts | Фиксированный текст, общая кнопка без UUID и номера |
| tests/telegram-business.test.ts | 23 новых unit/SSR component checks |
| tests/backend-telegram.test.ts | Сохранены проверки API/ошибок, усилен запрет передачи реквизитов |
| tests/integration/backend.test.ts | Реальный PostgreSQL/outbox + проверка обезличенного payload через подставной transport |
| scripts/telegram-business-check.ts | Новые loopback browser/SSR/a11y/consent/data leak сценарии |
| scripts/analytics-check.mjs | Новая цель и строго ограниченный source вместо старой цели |
| scripts/trust-check.mjs | Рабочий sameAs и contacts URL |
| scripts/contact-options-check.mjs | Рабочий contacts URL, фактическое наличие каналов в hero контактов |
| docs/architecture.md | Актуализирован поток служебного уведомления и добавлен Business-канал |
| docs/TELEGRAM_BUSINESS_INTEGRATION.md | Руководство сопровождения, все URL, приоритеты, ручная проверка |
| docs/TELEGRAM_BUSINESS_IMPLEMENTATION_REPORT.md | Настоящий отчёт |
| docs/LEGAL_PD_AUDIT_REPORT.md | Дополнение, предыдущие доказательства сохранены |
| docs/legal/OPERATOR_ACTIONS.md | Дополнение с действиями ИП и пределами подтверждения |

## 5. Карта точек входа

Точные URL приведены в следующей таблице по ключу. PASS здесь означает правильность href/атрибутов в локальном приложении, а не проверку назначения ссылки на серверах Telegram.

| Страница | Компонент / место | Источник | URL | Статус |
|---|---|---|---|---|
| / | FAQ, TelegramLink | general | https://t.me/m/4R-ClDAvZGEy | PASS SSR/browser |
| /contacts | contacts-hero | contacts | https://t.me/m/5F7XEv2mZmEy | PASS SSR/browser |
| /, /contacts, /services/websites, /services/automation, /for-agencies, /portfolio | ContactSection → ContactOptions | contacts | https://t.me/m/5F7XEv2mZmEy | PASS SSR/browser |
| /portfolio/turbohub, /portfolio/kep, /portfolio/galochka, /portfolio/rpabot, /portfolio/sudoku, /portfolio/emilia, /portfolio/togreece, /portfolio/alpek, /portfolio/muztorgpro, /portfolio/pod, /portfolio/dogs | Общий ContactSection → ContactOptions | contacts | https://t.me/m/5F7XEv2mZmEy | PASS SSR/browser |
| Обычная форма | LeadForm, ошибка | contacts | https://t.me/m/5F7XEv2mZmEy | PASS mocked error |
| Квиз главной | ProjectQuiz → LeadForm → ContactOptions; ошибка LeadForm | quiz | https://t.me/m/YvSp5Y6eNTIy | PASS complete/error/success |
| Все 19 публичных маршрутов, включая /privacy и /consent | SiteFooter | footer | https://t.me/m/yeiZpxb3YjQy | PASS SSR/browser desktop/mobile |

На success-экране ни обычной формы, ни квиза Telegram CTA изначально не было; новые CTA не добавлены. На экране результата контактные варианты появляются при открытии существующей формы, как ранее. Footer не зависит от текущего маршрута. Общий блок контактов на тематической странице имеет приоритет contacts; специального Telegram CTA услуги в текущем UI нет.

## 6. Статус бизнес-ссылок

| Источник | Точный URL | Конфиг | Использование UI | Тесты | Внешняя ручная проверка |
|---|---|---|---|---|---|
| general | https://t.me/m/4R-ClDAvZGEy | Да | FAQ | Unit + component SSR + browser | Требуется |
| hero | https://t.me/m/8ZxsPZIGYjJi | Да | Резерв | Unit + component SSR | До включения |
| contacts | https://t.me/m/5F7XEv2mZmEy | Да | Контакты, общий блок, ошибка формы | Unit + component SSR + browser | Требуется |
| footer | https://t.me/m/yeiZpxb3YjQy | Да | Все публичные футеры | Unit + component SSR + browser | Требуется |
| quiz | https://t.me/m/YvSp5Y6eNTIy | Да | Контакты и ошибка в квизе | Unit + component SSR + browser | Требуется |
| development | https://t.me/m/PluJCaAEYzI6 | Да | Резерв | Unit + component SSR | До включения |
| bots | https://t.me/m/0__JxB63Mzcy | Да | Резерв | Unit + component SSR | До включения |
| studios | https://t.me/m/cIt5hN2jM2Uy | Да | Резерв | Unit + component SSR | До включения |
| portfolio | https://t.me/m/eOrtdjIVMzVi | Да | Резерв | Unit + component SSR | До включения |
| blog | https://t.me/m/0S1eH2WHMDAy | Да | Резерв, блога нет | Unit + component SSR | До включения |

## 7. SEO

Person.sameAs на главной теперь `https://t.me/Spichak_dev`. В sameAs нет бизнес-URL; CTA не ведут на обычный профиль. Service, provider, canonical, robots, sitemap и административная noindex-политика сохранены. Специальный contactPoint не создавался: исходная архитектура не требовала его. JSON-LD продолжает использовать прежнюю безопасную сериализацию useJsonLd. Проверено 19 страниц на шести ширинах.

## 8. Безопасность

PASS: 10 уникальных точных HTTPS URL с t.me, `/m/ID`, без credentials/порта/query/hash; статические href без внешнего ввода; SSR и JS-off; защита от tabnabbing/referrer; отсутствие старого аккаунта, подмены href и hidden Telegram requests. Security headers/CSRF/rate-limit/серверная валидация не ослаблялись. Встроенный security scan проверил HTML/runtime config и 72 клиентских JS bundle, в том числе сравнение с настроенными секретами без вывода их значений. Bot API transport не попал в клиент.

Случайных новых телефонных данных не добавлялось. В исходном site.ts и контактах уже был явно публичный телефон владельца; он сохранён. Личный это или рабочий номер, из кода установить нельзя — владелец подтверждает допустимость публикации. Полный аудит всех XSS/логов всей системы этим изменением не заявляется; новая ссылка не использует v-html, произвольный URL или логирование полей.

**FAIL dependency audit:** `npm audit --omit=dev --json` сообщил одну critical в существующем `cross-spawn` (узел node_modules/cross-spawn; command injection на Windows при запуске batch). [Advisory GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). По выводу audit затронут диапазон >=7.0.0 <7.1.0; зависимость была до задачи, package/lock не изменялись. Это не доказанная эксплуатация сайта, но открытый риск перед запуском. Обновление дерева зависимостей и повторный аудит необходимы отдельно, без разрушительного npm audit fix --force.

## 9. Персональные данные

Публичный Telegram-канал: действие посетителя → фиксированный URL → внешний Telegram. Приложение не добавляет имя/контакт/описание/ответы/ID или токены. Browser no-referrer ограничивает Referer, но не исключает сетевое взаимодействие пользователя с Telegram после его собственного перехода.

Форма/квиз → прежний API → Zod/Origin/limits/consent/idempotency → PostgreSQL/согласие/история/outbox. Содержимое не переносится в Telegram. У существующего worker сохранены очередь/аренда/проверки допустимости обработки, но транспорт теперь отправляет только неизменный текст и общую ссылку кабинета; номер/UUID/дата/услуга/источник исключены. Ни real-режим, ни новая интеграция API не включались.

Клик → прежний opt-in → `telegram_click { source }`. Нет новых cookies, идентификаторов, записи источника в storage, серверного журнала кликов. Проверены синтетические маркеры в форме и квизе: неизменность href, отсутствие внешних запросов/утечек, отсутствие маркеров в аналитике и browser storage, error/success без автооткрытия Telegram. Проверка сетевых логов production и фактического размещения хранилищ — NOT VERIFIED.

## 10. Юридические ограничения

Это технический отчёт, не подтверждение полного соответствия закону. Правовая форма ИП задана владельцем; реквизиты/адрес/реальные процессы и договоры не верифицированы. Предыдущий профиль остаётся тестовым (`isTest`, отсутствие подтверждения), версию согласия не подменяли. Дополнена /privacy и сохранены исторические документы.

Проверка нормативных текстов 01.12.2026: доступная [ст. 12 152-ФЗ](https://www.consultant.ru/document/cons_doc_LAW_61801/e4ebbe1780de623c7cf32a59ca82a7bb523a25dd/) требует предварительной оценки трансграничной передачи и отдельного уведомления при её осуществлении. Для переписки ИП необходимо подтвердить получателей, страны, основание и применимый порядок; добровольный переход посетителя не решает эти вопросы автоматически. [Ст. 18](https://www.consultant.ru/document/cons_doc_LAW_61801/cbf4e15b7c330f9372e876cdf2bc928bad7950ef/) требует отдельной проверки фактической инфраструктуры; конфиг не доказывает размещение в РФ.

[Ст. 15 41-ФЗ, доступная редакция 26.07.2026](https://www.consultant.ru/document/cons_doc_LAW_502182/244fc8fa7b8d53dba1dd85e469f239c26c7152b6/) перечисляет специальные категории, включая публичный сектор, финансовые организации, связь, агрегаторы и определённые платформы. По текущему коду портфолио собственных услуг к ним не отнесено; универсальный запрет для любого ИП не выводится. Фактические виды деятельности владельца и применимость ограничений остаются юридической проверкой до использования канала.

Официальные [публикация 41-ФЗ](https://publication.pravo.gov.ru/document/0001202504010010) и [портал РКН](https://pd.rkn.gov.ru/cross-border-transmission/) вернули timeout; использованы тексты закона в правовой системе. Актуальность официальной редакции/отсутствие последующих изменений — NOT VERIFIED. Сохраняются предыдущие меры/действия по ст. 5–7, 9, 18.1, 19, 21, 22 из LEGAL_SOURCES и OPERATOR_ACTIONS. Уведомления не подавались от имени владельца.

## 11. Результаты тестирования

Артефакты лежат в игнорируемом `test-results/telegram-business/`; они не публикуются. Новые browser-сценарии считают href и перехватывают клики/запросы; фактическое открытие аккаунта ими не проверяется. Unit-тестов нового файла — 23; обновлённые серверные тесты не удалены и не отключены.

| Команда / проверка | Всего / passed / failed / skipped | Exit | Статус |
|---|---|---|---|
| npm run test:unit | 312 / 312 / 0 / 0, 23 файла | 0 | PASS |
| npm run test:integration | 29 / 29 / 0 / 0, 2 файла, настоящий PostgreSQL | 0 | PASS |
| npm run typecheck | Без счётчика тестов | 0 | PASS |
| npm run lint | Без ошибок/предупреждений | 0 | PASS |
| PORTFOLIO_BUILD_DIR=.data/qa-build/telegram-business npm run build | SSR + client + Nitro | 0 | PASS |
| npm run test:e2e -- --production | Desktop/tablet/mobile, 16 публичных форм, 5 веток квиза; авторизация/админка/mock worker | 0 | PASS |
| TEST_BASE_URL=<local> node --import tsx scripts/telegram-business-check.ts | 45 browser-сценариев, 0 ошибок/Telegram requests | 0 | PASS |
| TEST_BASE_URL=<local> node scripts/analytics-check.mjs | 11 целей, отказ/согласие/отзыв, без PII/дублирования init | 0 | PASS |
| TEST_BASE_URL=<local> node --env-file-if-exists=.env scripts/security-check.mjs | Headers/private routes/disabled collection; 72 JS bundles + SSR/secrets | 0 | PASS |
| TEST_BASE_URL=<local> node scripts/quiz-check.mjs | 7 ширин + 5 веток, mocked error/success, axe 0 | 0 | PASS |
| TEST_BASE_URL=<local> node scripts/trust-check.mjs | 114 page/viewport checks, 0 ошибок | 0 | PASS |
| TEST_BASE_URL=<local> node scripts/theme-check.mjs | 36 page/theme/viewport checks, SSR cookie persistence, keyboard/dialogs; axe violations 0 | 0 | PASS |
| TEST_BASE_URL=<enabled local> TEST_DISABLED_BASE_URL=<disabled local> node scripts/cookie-check.mjs | 5 групп: отключённая аналитика, адаптив, blocked storage, race, cross-tab; axe 0 | 0 | PASS |
| Локальный source/bundle scan, включая повторное URL decode и case-insensitive поиск | 264 активных файла + сборка; 0 старых аккаунтов | 0 | PASS |
| npm audit --omit=dev --json | 1 critical, прочие уровни 0 | 1 | FAIL, прежняя зависимость |
| git diff --check | README.md:203, прежняя пустая строка в конце; README в этой задаче не менялся | 2 | FAIL вне изменений задачи |
| Реальный @Spichak_dev / тексты / счётчики Telegram | Внешние переходы намеренно не выполнялись | — | NOT VERIFIED |
| LCP/CLS/INP, сравнение bundle с исходным состоянием | Нет сопоставимого исходного измерения | — | NOT VERIFIED |
| Production в РФ, TLS провайдера/БД/логи/копии, организационные требования | Нет подтверждений владельца/провайдера | — | NOT VERIFIED |

Фактические журналы: `unit-final.log`, `integration-final.log`, `typecheck-final.log`, `lint-final.log`, `build-final.log`, `backend-e2e-final.log`, `browser-final.log`, `browser-results.json`, `analytics-final.log`, `security-final.log`, `quiz.log`, `trust.log`, `themes.log`, `cookie.log`, `dependency-audit.json`, `source-audit.json`. Скриншоты home/quiz на 1440/390 px и вариантах consent; визуально просмотрены desktop и mobile контактные ссылки/квиз. Нет горизонтальной регрессии по существующим quiz/trust/theme/cookie тестам. Новых зависимостей и фоновых сетевых ресурсов нет; абсолютные performance-цифры не заявляются. Финальные дополнительные browser/theme/security проверки выполнены на последней production-сборке; после проверок собственные QA-серверы остановлены.

Промежуточные неуспешные запуски не скрыты: integration сначала 28/29, поскольку старый assertion ожидал запрещённые теперь реквизиты; обновлён на строгий запрет данных и повторён успешно. Первый backend E2E упал на поиске поля статуса при одновременных integration/build; после последовательного запуска полностью прошёл, без изменения админки. Изолированный browser/analytics сначала блокировался на согласии: сервер без БД не имел документа, а клиентский route mock не заменяет SSR useFetch. После запуска локального сервера с тестовой БД проверки прошли. Пропуски/пороги покрытия ради результата не менялись.

## 12. Найденные и исправленные проблемы

1. Единая старая личная ссылка и отображаемое имя → рабочая конфигурация, четыре разных назначения.
2. Личный URL в Person.sameAs → профиль рабочего аккаунта без бизнес-идентификатора.
3. Неполные rel/no-referrer на части ссылок → единый безопасный anchor.
4. Ошибка формы квиза могла вести по общему контакту → quiz с приоритетом внутри квиза.
5. Общие старые клики не различали источники → consent-gated telegram_click только с source.
6. Существующий служебный транспорт передавал номер/UUID/метаданные → фиксированный текст/общая кнопка; усилены unit и DB integration assertions.
7. QA ожидал старую ссылку и старую цель → обновлены точные ожидания без удаления проверок.
8. На визуальной проверке текст ошибки примыкал к ссылке → явно сохранён пробел.

## 13. Оставшиеся ограничения

Шесть ссылок пока не используются в UI осознанно. Проверка владельца ссылки/Telegram messages/counters — только вручную. Полная юридическая актуальность официальных источников не подтверждена из-за timeout. Production инфраструктура в РФ и организационные действия не подтверждены. В исходном public контакте есть телефон владельца, статус номера требует подтверждения. Есть одна прежняя critical dependency vulnerability. CRM, синхронизация переписки и API статистики не создавались. Новые ключи пригодны как будущий словарь, но не связывают клик с конкретным лидом.

## 14. Действия владельца

- С другого аккаунта на мобильном и Desktop проверить general/contacts/footer/quiz: рабочий профиль, текст, редактирование, отсутствие данных формы, правильный счётчик, отсутствие автоотправки. Шесть резервных — перед включением.
- В Telegram Business самостоятельно проверить экран чата, приветствие после сообщения, условия повторения/получателей. Эти механизмы различны; отсутствие приветствия при одном открытии ссылки не доказывает ошибку сайта.
- При необходимости создать/обновить цель Метрики telegram_click; source — единственный параметр. Проверить реальные настройки аккаунта отдельно, не считать локальный mock живым сервисом.
- Подтвердить публикацию телефонного контакта и рабочие реквизиты; утвердить документы новой версией без изменения старых consent snapshots.
- Закрыть применимые A/B/C из OPERATOR_ACTIONS: основания/сроки переписки, РКН/трансграничная оценка, права на материалы, доступ/удаление/инциденты, договоры и размещение всей инфраструктуры ПД в РФ.
- Обновить уязвимую зависимость безопасным способом, повторить audit и необходимые регрессии.
- После согласованного deploy проверить production SSR/URL, HTTPS/headers/redirects, отсутствие старого контакта и скрытых внешних запросов, реальные cookie consent и backend независимо от Telegram. В этой задаче deploy не разрешался и не выполнялся.

## 15. Итоговый статус

| Область | Оценка |
|---|---|
| Техническая реализация | Выполнена локально, дизайн/формы/квиз/согласия сохранены |
| Telegram Business | Код и href готовы; реальный профиль/сообщения/счётчики NOT VERIFIED |
| Тесты | Unit, integration, backend E2E, браузер, SSR, a11y, lint/typecheck/build пройдены; dependency audit FAIL отдельно |
| Документация | Руководство и отчёт созданы, юридические материалы дополнены |
| Юридическая готовность | Частично подтверждены технические меры; организационные/инфраструктурные/правовые блокеры открыты |
| Production | Не опубликован; окончательная приёмка и запуск требуют действий владельца |

Краткий git итог этого задания: 22 затронутых пути, в том числе 5 новых файлов (компонент, unit/component тест, browser script и два документа). Остальные изменения перечислены в разделе 4; множество этих путей было untracked до начала задачи. Не создавались commit/push/deploy; изменения других работ не сбрасывались.
