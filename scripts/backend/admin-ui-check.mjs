import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base = process.env.E2E_BASE_URL || 'http://127.0.0.1:3101'
assert(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Только локальный UI-тест')
const id = 'c5bf4b7b-752e-4c88-b76e-ef7216a12a11'
const date = '2026-11-29T09:00:00.000Z'
const row = { id, number: 'LEAD-900001', name: 'Синтетический пример', contact: 'sample@example.test', preferredContactMethod: 'email', serviceType: 'Сайт под ключ', source: 'quiz', status: 'new', priority: 'normal', createdAt: date, processingState: 'active', retentionUntil: '2026-12-29T09:00:00.000Z' }
const detail = { ...row, updatedAt: date, formId: 'quiz-main', pagePath: '/', projectType: 'Сайт под ключ', message: 'Синтетическая задача для проверки интерфейса.', legalBasis: 'consent', legalEvidence: '', processingBlocked: false, utm: {}, quiz: { recommendation: 'Предварительный план сайта', questions: [{ title: 'Тестовый вопрос', answer: 'Тестовый ответ' }] }, consents: [{ version: 'browser-test-v1', status: 'active', acceptedAt: date, revokedAt: null, contentHash: '0'.repeat(64), documentContent: 'Тестовое согласие для проверки интерфейса.' }], notes: [{ id, content: 'Синтетическая заметка.', createdAt: date, updatedAt: date }], history: [{ id, eventType: 'created', createdAt: date, changes: {} }] }
const browser = await chromium.launch()
await mkdir('test-results/backend', { recursive: true })
try {
  for (const width of [1440, 768, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } })
    const page = await context.newPage(); const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/api/admin/v1/**', async route => {
      const path = new URL(route.request().url()).pathname.replace('/api/admin/v1', '')
      const payload = path === '/auth/session' ? { user: { id, login: 'synthetic-admin', role: 'admin' }, csrfToken: 'a'.repeat(64) }
        : path === '/dashboard' ? { stats: { total: 1, new: 1, viewed: 0, inDiscussion: 0, accepted: 0, week: 1, month: 1, expiring: 0 }, sources: [{ source: 'quiz', count: 1 }], notifications: [{ status: 'sent', count: 1 }], latest: [row], trend: [{date:'2026-11-29',count:1}], period:30, timeZone:'Europe/Moscow' }
          : path === '/leads/search' ? { items: [row], total: 1, page: 1, pageSize: 25 }
            : path === '/leads/' + id ? detail
              : path === '/notifications' ? { mode: 'mock', configured:false, counts:[{status:'sent',count:1}], lastProcessedAt:date, settings: { enabled: true }, items: [{ id, status: 'sent', attempts: 1, createdAt: date, updatedAt: date, nextAttemptAt: date, lastErrorCode: null }] }
                : path === '/privacy/requests' ? { requests: [{ id, leadId: id, requestType: 'access', identityVerification: 'Синтетическая проверка личности.', basisReview: 'Синтетический разбор оснований.', otherBasis: false, status: 'open', createdAt: date }], expiring: [] } : { success: true }
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(payload) })
    })
    for (const [path, ready, name] of [['/admin', 'LEAD-900001', 'dashboard'], ['/admin/leads', 'LEAD-900001', 'leads'], ['/admin/leads/' + id, 'Синтетическая задача для проверки интерфейса.', 'detail'], ['/admin/privacy', 'Доступ / экспорт', 'privacy'], ['/admin/settings', 'Очередь уведомлений', 'settings']]) {
      await page.goto(base + path, { waitUntil: 'networkidle' })
      await page.getByText(ready, { exact: true }).filter({visible:true}).first().waitFor()
      assert.equal(await page.locator('.admin-error').count(), 0)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, path + ' at ' + width)
      assert.equal(await page.locator('script[src*="mc.yandex"]').count(), 0)
      await page.screenshot({ path: `test-results/backend/admin-${name}-${width}.png`, fullPage: true })
    }
    assert.deepEqual(errors, [])
    await context.close()
  }
  console.log('UI админки: 5 экранов × 3 ширины, без overflow и JS-ошибок. Данные/API подменены только в Playwright; реальные авторизация и БД этим тестом не подтверждаются.')
} finally { await browser.close() }

