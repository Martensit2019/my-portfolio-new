import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { createWriteStream, existsSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { chromium, type Page, type Locator } from 'playwright'
import { and, eq, gte, inArray } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { createDatabase } from '../server/db'
import { auditLogs, consents, leadEvents, leads, notificationOutbox, privacyRequests, rateLimits, users } from '../server/db/schema'
import { hashAdminPassword } from '../server/services/passwords'
import { publishConsent } from '../server/services/consents'
import { backendConfig } from '../server/config'
import { assertTestDatabase } from './backend/cli'
import { getQuizQuestions, quizEntry } from '../shared/quiz'
import { projects } from '../app/data/projects'

const smoke = process.argv.includes('--smoke')
const productionBuild = process.argv.includes('--production')
if (productionBuild && !existsSync('.output/server/index.mjs')) throw new Error('Сначала выполните npm run build для E2E готовой сборки.')
const base = process.env.E2E_BASE_URL || (smoke ? 'http://127.0.0.1:3101' : 'http://127.0.0.1:3112')
if (!['127.0.0.1','localhost'].includes(new URL(base).hostname)) throw new Error('E2E разрешён только на loopback.')
if (!smoke) {
  if (!process.env.TEST_DATABASE_URL) { process.stderr.write('Полный E2E не запущен: настройте TEST_DATABASE_URL и TEST_DATABASE_CONFIRM. Для проверки интерфейса без базы: npm run test:e2e -- --smoke\n'); process.exit(1) }
  assertTestDatabase(process.env.TEST_DATABASE_URL)
}
const connection = smoke ? undefined : createDatabase(process.env.TEST_DATABASE_URL!)
const config = backendConfig({ APP_ENV: 'test', DATA_HMAC_SECRET: randomBytes(32).toString('hex'), TELEGRAM_NOTIFICATION_MODE: 'mock' })
const login = 'e2e-' + randomUUID(); const password = randomBytes(24).toString('hex')
const rateKey = (scope: string, value: string) => createHmac('sha256', config.DATA_HMAC_SECRET).update(scope + ':' + value).digest('hex')
async function submitPublicForm(page: Page, button: Locator, success: Locator) {
  const [response] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/leads' && response.request().method() === 'POST'),
    button.click(),
  ])
  const body = await response.json() as { success?: boolean; data?: { code?: string } }
  assert([200, 201].includes(response.status()), `Приём заявки: HTTP ${response.status()}, code=${body.data?.code || 'UNKNOWN'}`)
  assert.equal(body.success, true, 'Сервер не подтвердил сохранение заявки')
  await success.waitFor()
}
async function resetSubmissionFixture() {
  // Независимые сценарии не должны исчерпать реальный лимит друг друга.
  // Удаляется только bucket данного запуска (секрет случайный), в подтверждённой test-БД.
  await connection!.db.delete(rateLimits).where(eq(rateLimits.key, rateKey('lead', '127.0.0.1')))
}
function runWorkerOnce() {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/notification-worker.ts', '--once'], { env: { ...process.env, APP_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL!, TELEGRAM_NOTIFICATION_MODE: 'mock' }, encoding: 'utf8', windowsHide: true, timeout: 15000 })
  assert.equal(result.status, 0, 'Отдельный mock worker завершился с ошибкой')
  assert(!result.stderr.includes('postgresql://'), 'В stderr worker утекли credentials')
  return result
}
const started = new Date(); const createdIds: string[] = []
let ownedServer: ChildProcess | undefined
let adminId = ''
let activePage: Page | undefined
await mkdir('test-results/backend', { recursive: true })
const browser = await chromium.launch()
try {
  if (connection) {
    await migrate(connection.db, { migrationsFolder: './drizzle' }); await publishConsent(connection.db, 30)
    const [user] = await connection.db.insert(users).values({ login, passwordHash: await hashAdminPassword(password) }).returning({ id: users.id }); adminId = user!.id
    const startupLog = createWriteStream('test-results/backend/server-startup.log', { mode: 0o600 })
    const serverArgs = productionBuild ? ['.output/server/index.mjs'] : ['node_modules/nuxt/bin/nuxt.mjs', 'dev', '--no-fork', '--host', '127.0.0.1', '--port', new URL(base).port]
    ownedServer = spawn(process.execPath, serverArgs, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOST: '127.0.0.1', PORT: new URL(base).port, NITRO_HOST: '127.0.0.1', NITRO_PORT: new URL(base).port, PORTFOLIO_BUILD_DIR: '.data/qa-build/e2e', NUXT_IGNORE_LOCK: '1', APP_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL!, APP_BASE_URL: base, LEAD_COLLECTION_ENABLED: 'true', ALLOW_LOCAL_TEST_LEADS: 'true', DATA_HMAC_SECRET: config.DATA_HMAC_SECRET, NUXT_SESSION_PASSWORD: randomBytes(32).toString('hex'), TELEGRAM_NOTIFICATION_MODE: 'mock' } })
    ownedServer.stdout?.pipe(startupLog, { end: false }); ownedServer.stderr?.pipe(startupLog, { end: false })
    ownedServer.once('exit', () => startupLog.end())
    let ready = false
    for (let attempt = 0; attempt < 90; attempt++) {
      try { if ((await fetch(base + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break } } catch { /* Ждём собственный локальный сервер. */ }
      await delay(1000)
    }
    assert(ready, 'Локальный тестовый сервер не запустился')
    // Health becomes ready before Nuxt compiles its first SSR page on a cold Windows cache.
    const warmup = await fetch(base + '/contacts', { signal: AbortSignal.timeout(60000) })
    assert.equal(warmup.status, 200, 'Первый SSR страницы контактов не подготовлен')
    await warmup.arrayBuffer()
  }
  for (const width of [1440, 768, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } })
    const page = await context.newPage()
    activePage = page
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
    await page.goto(base + '/contacts', { waitUntil: 'networkidle' })
    await page.locator('#lead-contact').waitFor()
    await page.locator('.form-submit').click()
    assert.equal(await page.locator('#lead-contact').getAttribute('aria-invalid'), 'true')
    assert.equal(await page.locator('#lead-consent').isChecked(), false)
    await page.screenshot({ path: `test-results/backend/contacts-${width}.png`, fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    const unauth = await context.request.get(base + '/api/admin/v1/leads')
    assert.equal(unauth.status(), 401)
    assert.match(unauth.headers()['cache-control'] || '', /no-store/)
    await page.goto(base + '/admin/login', { waitUntil: 'networkidle' })
    assert.equal(await page.locator('#admin-login').count(), 1)
    assert.equal(await page.locator('.site-header').count(), 0)
    assert.equal(await page.locator('script[src*="mc.yandex"]').count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.screenshot({ path: `test-results/backend/login-${width}.png`, fullPage: true })
    if (connection) {
      await page.locator('#admin-login').fill(login); await page.locator('#admin-password').fill(password)
      await page.getByRole('button', { name: 'Войти в кабинет', exact: true }).click(); await page.waitForURL(base + '/admin')
      if (width === 1440) {
        const apiMeasurements: { path: string; milliseconds: number; status: number }[] = []
        for (const path of ['/api/admin/v1/leads', '/api/admin/v1/dashboard?days=7', '/api/admin/v1/privacy/requests', '/api/admin/v1/notifications']) {
          for (let batch = 0; batch < 3; batch++) await Promise.all(Array.from({ length: 4 }, async () => {
            const start = performance.now(), response = await context.request.get(base + path)
            await response.body()
            assert.equal(response.status(), 200)
            apiMeasurements.push({ path, milliseconds: performance.now() - start, status: response.status() })
          }))
        }
        const { writeFile } = await import('node:fs/promises')
        await writeFile('test-results/backend/api-performance.json', JSON.stringify({ concurrency: 4, requests: 48, measurements: apiMeasurements, sqlQueryCount: 'Not instrumented; no sensitive query logging enabled', context: 'Owned loopback production build, small synthetic test database' }, null, 2))
      }
      await page.goto(base + '/contacts', { waitUntil: 'networkidle' })
      const email = `e2e-${randomUUID()}@example.test`
      await page.locator('#lead-method').selectOption('email'); await page.locator('#lead-contact').fill(email); await page.locator('#lead-consent').check()
      await submitPublicForm(page, page.locator('.form-submit'), page.locator('.form-success'))
      const [lead] = await connection.db.select().from(leads).where(eq(leads.contact, email)); assert(lead); createdIds.push(lead.id)
      assert.equal(lead.status, 'new'); assert.equal(lead.priority, 'normal')
      assert.equal((await connection.db.select().from(consents).where(eq(consents.leadId, lead.id))).length, 1)
      const [task] = await connection.db.select().from(notificationOutbox).where(gte(notificationOutbox.createdAt, lead.createdAt)).orderBy(notificationOutbox.createdAt).limit(1)
      assert(task && task.status === 'pending', 'Заявка должна сохраняться с pending-задачей при выключенном worker')
      for (let attempt = 0; attempt < 32; attempt++) {
        runWorkerOnce()
        const [processed] = await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id, task.id))
        if (processed?.status === 'sent') break
      }
      assert.equal((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id, task.id)))[0]?.status, 'sent')
      assert.equal((await connection.db.select().from(leads).where(eq(leads.contact, email))).length, 1)
      await resetSubmissionFixture()
      await page.goto(base + '/admin/leads/' + lead.id, { waitUntil: 'networkidle' })
      await page.getByLabel('Статус', { exact: true }).selectOption('contacted')
      await page.getByLabel('Приоритет', { exact: true }).selectOption('high')
      await page.getByRole('button', { name: 'Сохранить', exact: true }).click(); await page.locator('p.admin-success').filter({hasText:'Изменения сохранены.'}).waitFor()
      await page.getByLabel('Новая заметка').fill('Синтетическая заметка E2E')
      await page.getByRole('button', { name: 'Добавить заметку' }).click(); await page.getByText('Синтетическая заметка E2E', { exact: true }).waitFor()
      assert((await connection.db.select().from(leads).where(eq(leads.id, lead.id)))[0]?.status === 'contacted')
      assert.equal((await connection.db.select().from(leads).where(eq(leads.id, lead.id)))[0]?.priority, 'high')
      const sessionResponse = await context.request.get(base + '/api/admin/v1/auth/session')
      const session = await sessionResponse.json() as { csrfToken: string }
      const searchResponse = await context.request.post(base + '/api/admin/v1/leads/search', { headers: { Origin: base, 'X-CSRF-Token': session.csrfToken }, data: { search: email, status: 'contacted', priority: 'high', page: 1, pageSize: 10 } })
      assert.equal(searchResponse.status(), 200)
      const found = await searchResponse.json() as { items: { id: string }[]; total: number }; assert.equal(found.total, 1); assert.equal(found.items[0]?.id, lead.id)
      const csrfResponse = await context.request.patch(base + '/api/admin/v1/leads/' + lead.id, { headers: { Origin: base }, data: { status: 'spam', revision: lead.updatedAt.toISOString() } })
      assert.equal(csrfResponse.status(), 403)
      const history = await connection.db.select().from(leadEvents).where(eq(leadEvents.leadId, lead.id))
      assert(history.some(event => event.eventType === 'updated')); assert(history.some(event => event.eventType === 'note_added'))
      await page.screenshot({ path: `test-results/backend/detail-${width}.png`, fullPage: true })
      await page.getByRole('button', { name: 'Меню пользователя' }).click(); await page.getByRole('menuitem', { name: 'Выйти из кабинета' }).click(); await page.waitForURL(base + '/admin/login')
      assert.equal((await context.request.get(base + '/api/admin/v1/leads/' + lead.id)).status(), 401)
    }
    assert.deepEqual(errors, [], 'Ошибки браузерного JavaScript')
    await context.close()
    if (connection) console.log(`E2E кабинет и форма: ${width}px — пройдено`)
  }
  if (connection) {
    const context = await browser.newContext(); const page = await context.newPage()
    activePage = page
    for (const path of ['/', '/services/websites', '/services/automation', '/for-agencies', '/portfolio', ...projects.map(project => '/portfolio/' + project.slug)]) {
      await page.goto(base + path, { waitUntil: 'networkidle' })
      const email = `form-${randomUUID()}@example.test`
      await page.locator('#brief').scrollIntoViewIfNeeded()
      await page.locator('#lead-method').selectOption('email'); await page.locator('#lead-contact').fill(email); await page.locator('#lead-consent').check()
      await submitPublicForm(page, page.locator('#brief .form-submit'), page.locator('#brief .form-success'))
      const [lead] = await connection.db.select().from(leads).where(eq(leads.contact, email)); assert(lead); createdIds.push(lead.id)
      assert.equal(lead.pagePath, path)
      assert.equal(lead.formId, path.startsWith('/services/') ? 'service-main' : path === '/for-agencies' ? 'agency-main' : 'contact-section')
      await resetSubmissionFixture()
      console.log(`E2E публичная форма: ${path} — сохранена`)
    }
    for (const branch of quizEntry.options) {
      await page.goto(base, { waitUntil: 'networkidle' }); await page.getByRole('button', { name: 'Разобраться с задачей', exact: true }).click()
      const answers = [branch]; while (answers.length < 5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
      for (const answer of answers) { await page.locator('.quiz-options').getByText(answer, { exact: true }).click(); await page.locator('.quiz-next').click() }
      await page.locator('.quiz-next-step button').click()
      const email = `quiz-${randomUUID()}@example.test`
      await page.locator('#quiz-method').selectOption('email'); await page.locator('#quiz-contact').fill(email); await page.locator('#quiz-consent').check()
      await submitPublicForm(page, page.locator('.quiz-contact .form-submit'), page.locator('.quiz-contact .form-success'))
      const [lead] = await connection.db.select().from(leads).where(eq(leads.contact, email)); assert(lead); createdIds.push(lead.id); assert.deepEqual(lead.quizAnswers?.answers, answers)
      assert.equal((await connection.db.select().from(consents).where(eq(consents.leadId, lead.id))).length, 1)
      await resetSubmissionFixture()
      console.log(`E2E ветка квиза: ${branch} — сохранена`)
    }
    await page.goto(base + '/admin/login', { waitUntil: 'networkidle' }); await page.locator('#admin-login').fill(login); await page.locator('#admin-password').fill(password)
    await page.getByRole('button', { name: 'Войти в кабинет', exact: true }).click(); await page.waitForURL(base + '/admin')
    await page.goto(base + '/admin/leads/' + createdIds.at(-1), { waitUntil: 'networkidle' })
    await page.getByRole('heading', { name: 'Ответы квиза', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Меню пользователя' }).click(); await page.getByRole('menuitem', { name: 'Выйти из кабинета' }).click(); await page.waitForURL(base + '/admin/login')
    assert.equal((await context.request.get(base + '/api/admin/v1/leads')).status(), 401)
    await page.goBack({ waitUntil: 'networkidle' })
    await page.waitForURL(url=>url.pathname==='/admin/login')
    assert.equal(new URL(page.url()).searchParams.get('next'),'/admin/leads/'+createdIds.at(-1))
    assert.equal(await page.getByRole('heading', { name: 'Ответы квиза', exact: true }).count(), 0)
    assert.equal((await context.request.get(base + '/api/admin/v1/leads')).status(), 401)
    await context.close()
  }
  const sitemap = await (await fetch(base + '/sitemap.xml')).text(); assert(!sitemap.includes('/admin'))
  console.log(smoke ? 'SMOKE пройден: desktop/tablet/mobile, клиентская валидация, закрытый API, кабинет без аналитики и sitemap. Сохранение в PostgreSQL и авторизация не проверялись.' : 'Полный E2E пройден: формы, пять веток квиза, PostgreSQL, mock worker, вход, статусы, заметки; desktop/tablet/mobile.')
} catch (error) {
  if (activePage && !activePage.isClosed()) {
    await activePage.screenshot({ path: 'test-results/backend/e2e-failure.png', fullPage: true }).catch(() => {})
    console.error('E2E diagnostics:', JSON.stringify({
      path: new URL(activePage.url()).pathname,
      labels: (await activePage.locator('label').allTextContents()).map(text => text.trim().slice(0, 160)),
      errors: await activePage.locator('.admin-error, .form-error').allTextContents(),
    }))
  }
  throw error
} finally {
  await browser.close(); ownedServer?.kill('SIGTERM')
  if (connection) {
    if (createdIds.length) await connection.db.delete(leads).where(inArray(leads.id, createdIds))
    await connection.db.delete(rateLimits).where(inArray(rateLimits.key, [rateKey('lead', '127.0.0.1'), rateKey('login-ip', '127.0.0.1'), rateKey('login-account', login)]))
    await connection.db.delete(notificationOutbox).where(gte(notificationOutbox.createdAt, started))
    if (adminId) { await connection.db.delete(privacyRequests).where(eq(privacyRequests.actorId, adminId)); await connection.db.delete(auditLogs).where(and(eq(auditLogs.actorId, adminId), gte(auditLogs.createdAt, started))); await connection.db.delete(users).where(eq(users.id, adminId)) }
    await connection.pool.end()
  }
}


