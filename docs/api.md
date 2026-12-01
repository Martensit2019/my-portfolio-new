# API v1

Все JSON-запросы: `Content-Type: application/json`, максимум **16 KiB**, включая streaming без Content-Length. Неизвестные поля отклоняются. Серверные ошибки не раскрывают SQL, stack trace, секреты или payload. API same-origin, произвольный CORS не включён. Все API-ответы no-store; административные дополнительно private и noindex. Полные контракты: shared/schemas/leads.ts и shared/schemas/admin.ts; DTO: shared/types/api.ts. Этот документ не обслуживается публичным API.

## Публичная отправка

`POST /api/v1/leads`, заголовок `Idempotency-Key: UUID`, `Origin` текущего сайта. Пример синтетического тела после получения актуальной версии из GET /api/v1/consent:

```json
{
  "formId": "contact-main",
  "name": "Тестовый пример",
  "method": "email",
  "contact": "sample@example.test",
  "projectType": "Сайт под ключ",
  "message": "Синтетическая задача",
  "pagePath": "/contacts",
  "consent": { "accepted": true, "version": "dev-2026-11-29" },
  "website": ""
}
```

Версия выше — текущий development-пример, не production-документ. `formId`: contact-main (/contacts), service-main (существующие /services/*), agency-main (/for-agencies), contact-section (публичные контактные секции), quiz-main (квиз главной). Source назначает сервер. Разрешённые projectType совпадают с существующими вариантами формы. Один выбранный контакт: email, phone, telegram или max; имя и сообщение необязательны. Для quiz-main обязателен `quiz: { version: "2026-11-29-v1", answers: [пять фактических вариантов ответов] }`. Для других форм quiz запрещён. Рекомендация вычисляется на сервере общей логикой. Числовой бюджет этот квиз не собирает.

Необязательный utm — строгий объект source/medium/campaign/content/term до 60 символов. Сервер сохраняет только значения из UTM_ALLOWED_VALUES с безопасным форматом; по умолчанию ничего. Полные URL, query и неизвестные pagePath не сохраняются.

Новая заявка — 201, повтор — 200; оба возвращают `{ "success": true, "message": "Заявка успешно отправлена." }`, без ID и контактов. Повтор того же нормализованного payload использует прежний ключ; изменённая логическая попытка — новый. Старый `/api/lead` является alias **нового строгого контракта**. Старые клиенты без версии согласия и ключа отклоняются; обхода новых требований нет.

Коды: 400 invalid JSON; 403 origin/CSRF; 409 IDEMPOTENCY_CONFLICT / CONSENT_OUTDATED; 413 размер; 415 Content-Type; 422 валидация / источник; 429 rate limit (Retry-After); 503 приём выключен, нет БД/документа либо сервис временно недоступен. При старой версии согласия введённое остаётся в форме, флажок снимается, документ загружается заново. Ошибка consent не создаёт частичной заявки.

`GET /api/v1/consent` → version, content, isTest действующего документа. `GET /api/health` → `{ "status": "ok" }` означает liveness процесса, а не готовность БД или Telegram.

## Авторизация

POST /api/admin/v1/auth/login принимает login/password. Успех возвращает безопасный user DTO и csrfToken, устанавливает HttpOnly SameSite=Strict sealed cookie. GET /api/admin/v1/auth/session повторно проверяет PostgreSQL-сессию и активность администратора, возвращает user и csrfToken. POST /api/admin/v1/auth/logout принимает `{ "all": false }`; all=true отзывает все сессии пользователя и увеличивает session_version.

Все защищённые изменяющие запросы, **включая POST-поиск**, требуют cookie, точный Origin и `X-CSRF-Token` из login/session. Login защищён Origin, JSON и общими PostgreSQL-лимитами IP и логина. Токен сессии, password_hash, session secret и Telegram token в ответах отсутствуют. CSRF token намеренно доступен авторизованному клиенту. Встроенный /api/_auth/session закрыт; используется только указанный API.

## Административные маршруты

| Метод и путь после `/api/admin/v1` | Назначение / тело |
|---|---|
| GET /dashboard | Счётчики, последние заявки, распределение источников и очереди |
| GET /leads | Список с неперсональными query-фильтрами, без search |
| POST /leads/search | Поиск в теле; status/source/priority/serviceType, from/to ISO UTC, page, pageSize=10/25/50, sort=new_first/created_desc/created_asc |
| POST /leads | Ручная заявка: name/method/contact/source/projectType/message, legalBasis=contract/legal_obligation, legalEvidence 10–500 символов; фиктивного согласия нет |
| GET /leads/:id | Карточка, согласия со снимками, заметки, история, человекочитаемый квиз |
| PATCH /leads/:id | status и/или priority, обязательный revision=updatedAt последнего чтения; конфликт → 409 |
| GET /leads/:id/history | История без копий контактов и текстов |
| POST /leads/:id/archive | revision; архивирование не уничтожает данные |
| POST /leads/:id/notes | content 1–4000 символов |
| PATCH /leads/:id/notes/:noteId | Изменить content; note должен принадлежать указанной заявке |
| DELETE /leads/:id/notes/:noteId | Удалить заметку указанной заявки |
| GET /privacy/requests | Последние 100 запросов и до 100 ближайших сроков хранения |
| POST /privacy/requests | leadId, requestType, identityVerification, basisReview, otherBasis; проверка личности не подменяется автоматикой |
| POST /privacy/requests/:id | action=export/rectify/withdraw/restrict/destroy/complete, confirm для изменения; действие должно соответствовать типу запроса |
| GET /notifications | Последние 100 общих задач, режим и pause; без token/chat ID |
| PATCH /notifications/settings | `{ "enabled": false }` — пауза; режим и секреты меняются только в окружении |
| POST /notifications/:id/retry | Повтор только failed-задачи; с аудитом |

Privacy requestType: access, rectification, withdrawal, restriction, erasure. Rectify требует corrected={name,method,contact}; прежние заметки удаляются, чтобы не оставить старые контакты. Для withdrawal при otherBasis=true нужны alternativeBasis и retentionUntil. Destroy запрещён, пока запрос фиксирует другое действующее основание; оператор должен сначала проверить, прекратилось ли оно, и оформить соответствующий запрос. Export возвращает JSON непосредственно авторизованному клиенту, без публичного файла. Запросы помечаются выполненными после изменения; новый этап требует нового проверенного запроса.

Обычное изменение/контакты/заметки блокируются для restricted и истёкшего retention (423), просмотр карточки скрывает контакт, описание, квиз и заметки. Поиск субъекта выполняется POST и не меняет URL. До будущей CRM API не открывается внешним origin и не получает бессрочного универсального API-ключа.
