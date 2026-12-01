import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const widths = [320, 375, 390, 768, 1024, 1280, 1440]
const routes = ['/', '/portfolio', '/services/websites', '/services/automation', '/for-agencies', '/contacts']
const intents = [
  { cta: 'Обсудить сайт', key: 'websites', type: 'Сайт под ключ', route: '/services/websites' },
  { cta: 'Обсудить бота', key: 'telegram', type: 'Telegram-бот с админкой', route: '/services/automation' },
  { cta: 'Оценить задачу', key: 'frontend', type: 'Frontend / Vue 3', route: '/for-agencies' },
]
const report = { accessibility: [], ctas: [], forms: [], runtimeErrors: [] }
await mkdir('test-results/ux', { recursive: true })
const browser = await chromium.launch()
try {
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 960 } })
    await context.addInitScript(() => localStorage.setItem('as-analytics-consent', 'rejected'))
    const page = await context.newPage();
await mockLeadConsent(page);
    page.on('pageerror', error => report.runtimeErrors.push(error.message))
    for (const route of routes) {
      await page.goto(base + route, { waitUntil: 'networkidle' })
      await page.evaluate(async () => {
        document.querySelectorAll('img').forEach(img => { img.loading = 'eager' })
        await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => {})))
        await document.fonts.ready
      })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${route} ${width}: overflow`)
      if (route === '/') {
        assert.equal(await page.locator('#projects .project-card').count(), 4)
        assert.match(await page.locator('.portfolio-more').innerText(), /4 проекта из 11/)
        assert.equal(await page.locator('.hero h1 svg').count(), 0)
        assert.equal(await page.locator('.hero-benefits li').count(), 3)
        assert.equal(await page.locator('.faq-trigger').count(), 6)
        for (const [selector, name] of [['.hero', 'hero'], ['#projects', 'projects'], ['#about', 'about'], ['#brief', 'form']]) {
          await page.locator(selector).scrollIntoViewIfNeeded()
          await page.locator(selector).screenshot({ path: `test-results/ux/${name}-${width}.png`, style: '.skip-link{visibility:hidden!important}' })
        }
      }
      if (route === '/portfolio') assert.equal(await page.locator('.project-card').count(), 11)
      const intent = intents.find(item => item.route === route)
      if (intent) assert.equal(await page.locator('#lead-type').inputValue(), intent.type, `${route}: embedded form type`)
      const results = await new AxeBuilder({ page }).analyze()
      if (results.violations.length) await writeFile(`test-results/ux/violations-${route.replaceAll('/', '-')}-${width}.json`, JSON.stringify(results.violations, null, 2))
      assert.equal(results.violations.length, 0, `${route} ${width}: accessibility violations`)
      report.accessibility.push({ route, width, violations: 0 })
    }
    for (const intent of intents) {
      await page.goto(base, { waitUntil: 'networkidle' })
      await page.locator('#services').getByRole('link', { name: intent.cta, exact: true }).click()
      await page.waitForURL(`**/contacts?service=${intent.key}#brief`)
      await page.waitForFunction(type => document.querySelector('#lead-type')?.value === type, intent.type)
      assert.equal(await page.locator('#lead-type').inputValue(), intent.type)
      assert.equal(await page.locator('#lead-name').getAttribute('required'), null)
      assert.notEqual(await page.locator('#lead-contact').getAttribute('required'), null)
      assert.notEqual(await page.locator('#lead-consent').getAttribute('required'), null)
      report.ctas.push({ width, intent: intent.key, selected: intent.type })
    }
    await page.locator('#brief .form-submit').click()
    assert.equal(await page.locator('#lead-contact').evaluate(el => document.activeElement === el), true)
    await page.locator('#lead-method').selectOption('email')
    await page.locator('#lead-contact').fill('ux-test@example.com')
    await page.locator('#lead-consent').check()
    let payload
    await page.route('**/api/v1/leads', async route => {
      payload = route.request().postDataJSON()
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' })
    })
    await page.locator('#brief .form-submit').click()
    await page.locator('.form-success').waitFor()
    assert.equal(payload.name, '')
    assert.equal(payload.projectType, 'Frontend / Vue 3')
    assert.equal(payload.consent.accepted, true)
    assert.match(await page.locator('.form-success').innerText(), /Спасибо!/)
    report.forms.push({ width, withoutName: true, delivery: 'mocked' })
    await context.close()
    console.log(`UX: ${width}px passed (6 axe audits, 3 service CTAs, form without name)`)
  }
  assert.deepEqual(report.runtimeErrors, [])
} finally {
  await browser.close()
  await writeFile('test-results/ux-report.json', JSON.stringify(report, null, 2))
}
