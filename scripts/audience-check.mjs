import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const variants = [
  { path: '/services/websites', nav: 'Сайты под ключ', intent: 'websites', type: 'Сайт под ключ', cta: 'Обсудить сайт', examples: ['/portfolio/galochka', '/portfolio/emilia'] },
  { path: '/for-agencies', nav: 'Для студий', intent: 'frontend', type: 'Frontend / Vue 3', cta: 'Оценить задачу', examples: ['/portfolio/sudoku', '/portfolio/rpabot', '/portfolio/alpek'] },
]
variants.push({ path: '/services/automation', nav: 'Telegram-боты', intent: 'telegram', type: 'Telegram-бот с админкой', cta: 'Обсудить Telegram-бота', examples: ['/portfolio/turbohub', '/portfolio/kep'] })
const report = { journeys: [], metadata: [], errors: [] }
await mkdir('test-results/audiences', { recursive: true })
const browser = await chromium.launch()
try {
  for (const [width, height] of [[320, 568], [375, 812], [390, 844], [768, 1024], [1024, 768], [1280, 900], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
await mockLeadConsent(page);
    page.on('pageerror', error => report.errors.push(error.message))
    for (const variant of variants) {
      await page.goto(base, { waitUntil: 'networkidle' })
      if (await page.locator('.cookie-notice').isVisible()) await page.getByRole('button', { name: 'Только необходимые', exact: true }).click()
      assert.equal(await page.locator('#services .service-card:not(.additional)').count(), 2)
      assert.equal(await page.locator('#services .service-card.additional').count(), 1)
      assert.match(await page.locator('.hero h1').innerText(), /Разработаю сайт/)
      let nav = page.locator('.desktop-nav')
      if (width < 1200) {
        await page.getByRole('button', { name: 'Открыть меню' }).click()
        nav = page.locator('.mobile-dialog')
      }
      await nav.getByRole('link', { name: variant.nav, exact: true }).click()
      await page.waitForURL(base + variant.path)
      await page.waitForFunction(type => document.querySelector('#lead-type')?.value === type, variant.type)
      assert.equal(await page.locator('.mobile-dialog').evaluate(el => el.open), false)
      assert.equal(await page.locator('.header-cta').innerText(), variant.intent === 'telegram' ? 'Обсудить бота' : variant.cta)
      assert.equal(await page.locator('h1').count(), 1)
      assert.equal(await page.locator('.detail-card').count(), variant.intent === 'telegram' ? 5 : 6)
      assert.equal(await page.locator('.journey-step').count(), 5)
      if (variant.intent === 'frontend') assert.match(await page.locator('.journey-step').last().innerText(), /Передаю код/)
      const examples = await page.locator('.projects-grid .project-card h3 a').evaluateAll(els => els.map(el => el.getAttribute('href')))
      assert.deepEqual(examples, variant.examples)
      const metadata = await page.evaluate(() => ({ title: document.title, description: document.querySelector('meta[name="description"]').content, ogTitle: document.querySelector('meta[property="og:title"]').content, ogDescription: document.querySelector('meta[property="og:description"]').content, canonical: document.querySelector('link[rel="canonical"]').href, ogUrl: document.querySelector('meta[property="og:url"]').content, schema: [...document.querySelectorAll('script[type="application/ld+json"]')].map(el => JSON.parse(el.textContent)) }))
      assert.ok(metadata.canonical.endsWith(variant.path))
      assert.equal(metadata.ogUrl, metadata.canonical)
      assert.equal(metadata.description, metadata.ogDescription)
      assert.ok(metadata.schema.some(item => item['@type'] === 'Service' && item.provider?.name === 'Андрей Спичак'))
      if (width === 1440) report.metadata.push({ path: variant.path, ...metadata })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await page.locator('.service-page-hero').screenshot({ path: `test-results/audiences/${variant.intent}-${width}.png`, style: '.skip-link{visibility:hidden!important}' })
      await page.locator('.service-page-hero').getByRole('link', { name: variant.cta, exact: true }).click()
      await page.waitForURL(`**/contacts?service=${variant.intent}#brief`)
      await page.waitForFunction(type => document.querySelector('#lead-type')?.value === type, variant.type)
      assert.equal(await page.locator('#brief .form-submit').innerText(), variant.intent === 'telegram' ? 'Обсудить бота' : variant.cta)
      await page.locator('#lead-method').selectOption('email')
      await page.locator('#lead-contact').fill('audience-test@example.com')
      await page.locator('#lead-consent').check()
      let payload
      await page.route('**/api/v1/leads', async route => {
        payload = route.request().postDataJSON()
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' })
      })
      await page.locator('#brief .form-submit').click()
      await page.locator('.form-success').waitFor()
      assert.equal(payload.projectType, variant.type)
      assert.equal(payload.name, '')
      assert.equal(payload.consent.accepted, true)
      await page.unroute('**/api/v1/leads')
      report.journeys.push({ width, height, path: variant.path, direction: payload.projectType, navigation: 'passed', form: 'mocked success' })
    }
    console.log(`Audiences ${width}×${height}: all three journeys passed`)
    await page.close()
  }
  assert.equal(new Set(report.metadata.map(item => item.title)).size, 3)
  assert.equal(new Set(report.metadata.map(item => item.description)).size, 3)
  const page = await browser.newPage();
await mockLeadConsent(page);
  for (const slug of ['turbohub', 'kep', 'galochka', 'rpabot', 'emilia', 'togreece', 'alpek', 'muztorgpro', 'pod', 'dogs']) {
    await page.goto(`${base}/portfolio/${slug}`, { waitUntil: 'networkidle' })
    for (const title of ['Бизнес-задача', 'Структура и тексты', 'Техническая реализация']) assert.equal(await page.getByRole('heading', { name: title, exact: true }).count(), 1)
    const actions = page.locator('.case-audience-actions')
    assert.equal(await actions.getByRole('link', { name: 'Обсудить сайт' }).getAttribute('href'), '/contacts?service=websites#brief')
    assert.equal(await actions.getByRole('link', { name: 'Оценить задачу' }).getAttribute('href'), '/contacts?service=frontend#brief')
  }
  await page.close()
  assert.deepEqual(report.errors, [])
} finally {
  await browser.close()
  await writeFile('test-results/audience-report.json', JSON.stringify(report, null, 2))
}
