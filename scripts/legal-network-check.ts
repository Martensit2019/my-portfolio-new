import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, type BrowserContext } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { getQuizQuestions, quizEntry } from '../shared/quiz'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const enabledBase = process.env.TEST_ANALYTICS_BASE_URL || 'http://127.0.0.1:3011'
const disabledBase = process.env.TEST_DISABLED_BASE_URL || 'http://127.0.0.1:3001'
for (const value of [base, enabledBase, disabledBase]) assert.equal(new URL(value).hostname, '127.0.0.1')
const browser = await chromium.launch()
const hosts: Record<string, number> = {}, checks: string[] = []
const key = 'as-analytics-consent-v1', marker = 'legal-synthetic@example.test'
const contexts: BrowserContext[] = []
async function contextFor(origin: string, stub = false) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } })
  context.setDefaultNavigationTimeout(60000)
  contexts.push(context)
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue()
    hosts[url.hostname] = (hosts[url.hostname] || 0) + 1
    if (stub && url.href === 'https://mc.yandex.ru/metrika/tag.js') return route.fulfill({ contentType: 'application/javascript', body: '/* isolated queue-only transport: no SDK and no delivery */' })
    return route.abort()
  })
  return context
}
try {
  await mkdir('.data/legal-pd-qa', { recursive: true })
  const context = await contextFor(base), page = await context.newPage()
  for (const path of ['/', '/services/websites', '/services/automation', '/for-agencies', '/portfolio', ...['turbohub', 'kep', 'galochka', 'rpabot', 'emilia', 'togreece', 'alpek', 'muztorgpro', 'pod', 'dogs', 'sudoku'].map(slug => '/portfolio/' + slug), '/contacts', '/privacy', '/consent', '/emilia/', '/muztorgpro/', '/togreece/', '/alpek/index.html', '/alpek/catalogue.html', '/alpek/contacts.html', '/alpek/photogallery.html', '/pod/', '/dogs/']) {
    await page.goto(base + path, { waitUntil: 'networkidle' })
    assert.equal(await page.locator('script[src*="mc.yandex"]').count(), 0)
    if (path === '/contacts') {
      assert.equal(await page.locator('#lead-consent').isChecked(), false)
      for (const path of ['/consent', '/privacy']) assert.equal(await page.locator(`form a[href="${path}"][target="_blank"]`).count(), 1)
      await page.locator('#lead-method').selectOption('email'); await page.locator('#lead-contact').fill(marker)
      const storage = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }))
      assert(!storage.includes(marker))
      const stores = await page.evaluate(async () => ({
        indexedDatabases: (await indexedDB.databases()).length,
        cacheStorageKeys: await caches.keys(),
        serviceWorkers: (await navigator.serviceWorker.getRegistrations()).length,
      }))
      assert.deepEqual(stores, { indexedDatabases: 0, cacheStorageKeys: [], serviceWorkers: 0 })
    }
  }
  assert.deepEqual(hosts, {}, 'Неожиданные внешние запросы; сеть блокирована')
  await page.goto(base + '/', { waitUntil: 'networkidle' })
  assert.equal(await page.locator('.cookie-notice').count(), 0)
  await page.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await page.getByText('Яндекс Метрика сейчас отключена:', { exact: false }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Принять все', exact: true }).count(), 0)
  await page.getByRole('button', { name: 'Закрыть настройки' }).click()
  for (const branch of quizEntry.options) {
    await page.goto(base + '/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Разобраться с задачей', exact: true }).click()
    const answers = [branch]
    while (answers.length < 5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
    for (const choice of answers) {
      await page.locator('.quiz-option').filter({ hasText: choice }).click()
      await page.locator('.quiz-next').click()
    }
    await page.locator('.quiz-result').waitFor()
    await page.locator('.quiz-next-step button').click()
    assert.equal(await page.locator('.quiz-dialog input[type="checkbox"]').isChecked(), false)
    await page.keyboard.press('Escape')
  }
  checks.push('Чистый контекст: 28 публичных/архивных маршрутов, формы, 5 веток квиза, 0 внешних запросов; аналитика выключена; ПД отсутствуют в storage')
  for (const theme of ['dark', 'light']) {
    await context.addCookies([{ name: 'portfolio-theme', value: theme, url: base }])
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      for (const path of ['/privacy', '/consent']) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
        assert.deepEqual(result.violations.map(v => v.id), [])
      }
    }
  }
  checks.push('Юридические страницы: 12 axe-проверок без нарушений; 320/390/1440, светлая/тёмная темы')
  const unavailable = await contextFor(disabledBase), up = await unavailable.newPage()
  let submittedWithoutDocument = 0
  up.on('request', request => { if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/leads') submittedWithoutDocument++ })
  await up.goto(disabledBase + '/contacts', { waitUntil: 'networkidle' })
  assert.equal(await up.locator('#lead-consent').isDisabled(), true)
  assert.equal(await up.locator('#lead-consent').isChecked(), false)
  await up.getByText('Текст согласия пока недоступен.', { exact: false }).waitFor()
  await up.locator('#lead-method').selectOption('email'); await up.locator('#lead-contact').fill(marker)
  await up.locator('.form-submit').click()
  assert.equal(submittedWithoutDocument, 0)
  checks.push('Недоступный документ согласия: checkbox disabled/unchecked, пояснение пользователю, POST не отправляется')
  const analytics = await contextFor(enabledBase, true), ap = await analytics.newPage()
  await ap.goto(enabledBase + '/?email=' + marker + '#private', { waitUntil: 'networkidle' })
  assert.equal(hosts['mc.yandex.ru'] || 0, 0)
  await ap.getByRole('button', { name: 'Только необходимые', exact: true }).click()
  await ap.reload({ waitUntil: 'networkidle' }); assert.equal(hosts['mc.yandex.ru'] || 0, 0)
  await ap.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await ap.getByRole('button', { name: 'Принять все', exact: true }).click()
  await ap.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'init'))
  let calls = await ap.evaluate(() => window.ym!.a!)
  assert(!JSON.stringify(calls).includes(marker)); assert(!JSON.stringify(calls).includes('#private'))
  await ap.reload({ waitUntil: 'networkidle' }); await ap.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'init'))
  await ap.locator('.desktop-nav:visible a[href="/portfolio"], .site-footer a[href="/portfolio"]').first().click()
  await ap.waitForURL('**/portfolio')
  await ap.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await ap.getByRole('button', { name: 'Только необходимые', exact: true }).click()
  calls = await ap.evaluate(() => window.ym!.a!)
  assert(calls.some(call => call[1] === 'destruct'))
  assert.equal(calls.filter(call => call[1] === 'init').length, 1)
  await ap.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await ap.getByRole('button', { name: 'Принять все', exact: true }).click()
  await ap.evaluate(() => { const a = document.createElement('a'); a.href = '/admin/login'; a.id = 'qa-admin-transition'; document.body.append(a) })
  // Exercise the SPA router itself; its guard must force a clean document.
  await ap.evaluate(async () => {
    const app = document.querySelector('#__nuxt') as Element & { __vue_app__?: { config: { globalProperties: { $router: { push: (path: string) => Promise<unknown> } } } } }
    await app.__vue_app__!.config.globalProperties.$router.push('/admin/login')
  }).catch(() => { /* The document may be destroyed by location.assign. */ })
  await ap.waitForURL('**/admin/login'); await ap.waitForLoadState('networkidle')
  assert.equal(await ap.locator('script[src*="mc.yandex"]').count(), 0)
  assert.equal(await ap.evaluate(() => typeof window.ym), 'undefined')
  assert.equal((await analytics.request.get(enabledBase + '/api/admin/v1/leads')).status(), 401)
  assert.equal(await ap.evaluate(key => JSON.parse(localStorage.getItem(key)!).status, key), 'accepted')
  checks.push('Подставной transport: opt-in, отказ/reload, повторное посещение, SPA, отзыв/destruct, 1 init/документ, чистый документ admin и 401 API; ни одной отправки сервису')
  assert.deepEqual(Object.keys(hosts), ['mc.yandex.ru'])
  await writeFile('.data/legal-pd-qa/network-report.json', JSON.stringify({ checks, attemptedExternalHosts: hosts, externalDelivery: false, analyticsTransport: 'intercepted queue-only stub' }, null, 2))
  console.log(checks.join('\n'))
} finally { for (const context of contexts) await context.close(); await browser.close() }
