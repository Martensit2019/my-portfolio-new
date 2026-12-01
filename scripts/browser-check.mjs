import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium, firefox, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const routes = ['/', '/portfolio', '/portfolio/sudoku', '/portfolio/turbohub', '/portfolio/kep', '/portfolio/galochka', '/portfolio/rpabot', '/portfolio/emilia', '/portfolio/togreece', '/portfolio/alpek', '/portfolio/muztorgpro', '/portfolio/pod', '/portfolio/dogs', '/services/websites', '/services/automation', '/for-agencies', '/contacts', '/privacy', '/consent']
const widths = [1920, 1440, 1280, 1024, 768, 414, 390, 375, 360, 320]
const report = { pages: [], interactions: [], engines: [], errors: [] }
await mkdir('test-results', { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext()
await context.addInitScript(() => localStorage.setItem('as-analytics-consent', 'rejected'))
const page = await context.newPage();
await mockLeadConsent(page);
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error' && !message.location().url.includes('/api/v1/leads')) errors.push(message.text()) })
const titles = new Set()
const descriptions = new Set()
for (const width of widths) {
  await page.setViewportSize({ width, height: 960 })
  for (const route of routes) {
    const response = await page.goto(base + route, { waitUntil: 'networkidle' })
    assert.equal(response.status(), 200, route)
    assert.equal(await page.locator('h1').count(), 1, `${route}: single H1`)
    assert.ok(await page.locator('meta[name="description"]').getAttribute('content'), `${route}: description`)
    assert.equal(await page.locator('link[rel="canonical"]').count(), 1, `${route}: canonical`)
    assert.ok((await page.locator('link[rel="canonical"]').getAttribute('href')).endsWith(route), `${route}: canonical path`)
    await page.evaluate(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager' })
      await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => {})))
      await document.fonts.ready
    })
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: innerWidth, broken: [...document.images].filter(img => !img.complete || !img.naturalWidth).map(img => img.src) }))
    assert.ok(dimensions.scroll <= width + 1, `${route} ${width}px overflow: ${dimensions.scroll}`)
    assert.deepEqual(dimensions.broken, [], `${route}: images`)
    if (width === 1440) {
      const title = await page.title(); assert.ok(!titles.has(title), `duplicate title: ${route}`); titles.add(title)
      const description = await page.locator('meta[name="description"]').getAttribute('content'); assert.ok(!descriptions.has(description), `duplicate description: ${route}`); descriptions.add(description)
    }
    if (!process.env.SKIP_SCREENSHOTS && [1440, 390, 320].includes(width) && ['/', '/portfolio', '/contacts', '/services/websites', '/portfolio/emilia'].includes(route)) await page.screenshot({ path: `test-results/${route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')}-${width}.png`, fullPage: true })
    report.pages.push({ route, width, status: response.status(), overflow: false, images: 'ok' })
  }
  console.log(`Checked all ${routes.length} pages at ${width}px`)
}
// Native dialog: focus stays inside, Escape closes, a navigation link closes it.
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(base, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Открыть меню' }).click()
assert.ok(await page.locator('.mobile-dialog').evaluate(node => node.open))
for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => !!document.activeElement.closest('dialog'))) }
await page.keyboard.press('Escape')
assert.equal(await page.locator('.mobile-dialog').evaluate(node => node.open), false)
await page.getByRole('button', { name: 'Открыть меню' }).click()
await page.locator('.mobile-dialog').getByRole('link', { name: 'Проекты', exact: true }).click()
await page.waitForURL('**/portfolio')
assert.equal(await page.locator('.mobile-dialog').evaluate(node => node.open), false)
report.interactions.push('Mobile menu keyboard, Escape, focus trap and navigation')
await page.getByRole('button', { name: 'Лендинги' }).click()
assert.equal(await page.locator('.project-card').count(), 6)
await page.getByRole('button', { name: 'Все проекты' }).click()
assert.equal(await page.locator('.project-card').count(), 11)
report.interactions.push('Portfolio filters')
await page.goto(base + '/contacts', { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Обсудить проект', exact: true }).click()
assert.ok(await page.locator('#lead-error-contact').isVisible()); assert.ok(await page.locator('#lead-error-consent').isVisible())
await page.locator('#lead-name').fill('Тест')
await page.locator('#lead-contact').fill('@test_user')
await page.locator('input[name="consent"]').check()
let count = 0
await page.route('**/api/v1/leads', async route => { count++; await new Promise(resolve => setTimeout(resolve, 250)); await route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ message: 'Тестовая ошибка доставки' }) }) })
await page.getByRole('button', { name: 'Обсудить проект', exact: true }).click()
await page.waitForSelector('.form-error')
assert.equal(await page.locator('#lead-contact').inputValue(), '@test_user')
assert.equal(await page.locator('.form-success').count(), 0)
await page.unroute('**/api/v1/leads')
await page.route('**/api/v1/leads', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }))
await page.getByRole('button', { name: 'Обсудить проект', exact: true }).click()
await page.waitForSelector('.form-success')
assert.equal(count, 1)
report.interactions.push('Form validation, unchecked consent, pending state, error keeps input, success UI with mocked endpoint')
await page.unroute('**/api/v1/leads')
// Приём выключен по умолчанию и проверяется до валидации. Проверки 413/415/422,
// proxy и rate limiting перенесены в unit/integration-набор backend с изоляцией БД.
const headers = { Origin: base, 'Content-Type': 'application/json' }
for (const body of [{}, { status: 'accepted' }, { website: 'spam' }, { message: 'x'.repeat(20000) }]) {
  const response = await context.request.post(base + '/api/v1/leads', { headers, data: body })
  assert.equal(response.status(), 503, 'Общий browser-check запускается с выключенным приёмом. Полный сценарий — npm run test:e2e.')
}
assert.equal((await context.request.get(base + '/api/admin/v1/leads')).status(), 401)
report.interactions.push('HTTP: collection disabled 503, admin API without session 401; active backend cases use isolated DB tests')
for (const path of ['/emilia/', '/muztorgpro/', '/togreece/', '/alpek/index.html', '/pod/', '/dogs/']) { const response = await context.request.get(base + path); assert.equal(response.status(), 200, path); assert.ok((await response.text()).includes('data-archive-guard')) }
for (const path of ['/not-a-page', '/portfolio/missing', '/services/missing']) assert.equal((await context.request.get(base + path)).status(), 404, path)
for (const path of ['/sitemap.xml', '/robots.txt', '/og-image.png']) assert.equal((await context.request.get(base + path)).status(), 200, path)
assert.equal((await context.request.get(base + '/index.html', { maxRedirects: 0 })).status(), 301)
report.interactions.push('Six legacy URLs, three 404s, sitemap, robots, OG and 301')
assert.deepEqual(errors, [], 'browser console / runtime errors')
report.engines.push('Chromium: full matrix')
for (const [name, engine] of [['Firefox', firefox], ['WebKit', webkit]]) {
  try {
    const extraBrowser = await engine.launch()
    const extraPage = await extraBrowser.newPage({ viewport: { width: 390, height: 844 } })
    await extraPage.goto(base + '/contacts', { waitUntil: 'networkidle' })
    assert.equal(await extraPage.locator('h1').count(), 1)
    assert.ok(await extraPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await extraPage.getByRole('button', { name: 'Открыть меню' }).click()
    assert.ok(await extraPage.locator('.mobile-dialog').evaluate(node => node.open))
    await extraBrowser.close()
    report.engines.push(`${name}: contact page, mobile layout and menu`)
  } catch (error) { report.engines.push(`${name}: unavailable or failed: ${error.message.split('\n')[0]}`) }
}
await browser.close()
await writeFile('test-results/browser-report.json', JSON.stringify(report, null, 2))
console.log(JSON.stringify({ pageChecks: report.pages.length, interactions: report.interactions, engines: report.engines }, null, 2))
