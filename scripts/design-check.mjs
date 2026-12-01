import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3001'
const browser = await chromium.launch()
const report = { layouts: [], interactions: [], accessibility: [], errors: [] }
await mkdir('test-results/design', { recursive: true })
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  await context.addInitScript(() => {
    try { localStorage.setItem('as-analytics-consent-v1', JSON.stringify({ status: 'rejected', version: 1, chosenAt: new Date().toISOString() })) } catch { /* Sandboxed frames have no storage. */ }
  })
  const page = await context.newPage();
await mockLeadConsent(page);
  page.on('pageerror', error => report.errors.push(error.message))
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 960 })
    for (const route of ['/', '/portfolio', '/portfolio/galochka', '/services/websites', '/for-agencies', '/contacts']) {
      const response = await page.goto(base + route, { waitUntil: 'networkidle' })
      assert.equal(response.status(), 200, route)
      assert.equal(await page.locator('h1').count(), 1)
      await page.evaluate(async () => {
        document.querySelectorAll('img').forEach(img => { img.loading = 'eager' })
        await Promise.all([...document.images].map(img => img.decode().catch(() => {})))
        await document.fonts.ready
      })
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        broken: [...document.images].filter(img => !img.naturalWidth).map(img => img.src),
        background: getComputedStyle(document.body).backgroundColor,
      }))
      assert.equal(layout.overflow, false, `${route} overflow at ${width}`)
      assert.deepEqual(layout.broken, [], `${route} broken images`)
      assert.equal(layout.background, 'rgb(8, 12, 23)')
      if (route === '/') {
        assert.equal(await page.locator('.service-card').count(), 3)
        assert.equal(await page.locator('.standards-inner article').count(), 6)
        assert.equal(await page.locator('#projects .project-card').count(), 4)
        assert.equal(await page.locator('.faq-trigger').count(), 6)
        assert.equal(await page.locator('.journey-card').count(), 5)
        assert.equal(await page.locator('#quiz').count(), 1)
        assert.match(await page.locator('.portfolio-more').innerText(), /4 проекта из 11/)
        for (const [section, grid] of [['#services', '.service-grid'], ['.standards-section', '.standards-inner'], ['#projects', '.projects-grid'], ['.process-section', '.work-journey']]) {
          const heading = await page.locator(section + ' h2').boundingBox()
          const content = await page.locator(section + ' ' + grid).boundingBox()
          assert.ok(heading.y + heading.height < content.y, `${section}: header must be above grid`)
        }
        for (const selector of ['.quiz-banner', '.journey-card']) {
          const appearance = await page.locator(selector).first().evaluate(el => ({ background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }))
          assert.notEqual(appearance.color, appearance.background, selector)
        }
        if ([1440, 390, 320].includes(width)) {
          await page.screenshot({ path: `test-results/design/home-${width}.png`, fullPage: true })
          await page.locator('.hero').screenshot({ path: `test-results/design/hero-${width}.png` })
        }
      }
      if (width === 1440 || (width === 390 && route === '/')) {
        const results = await new AxeBuilder({ page }).analyze()
        report.accessibility.push({ route, width, violations: results.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })) })
      }
      report.layouts.push({ route, width, status: response.status() })
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Открыть меню' }).click()
  assert.ok(await page.locator('.mobile-dialog').evaluate(el => el.open))
  await page.keyboard.press('Tab')
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('dialog')))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.mobile-dialog').evaluate(el => el.open), false)
  const question = page.locator('.faq-trigger').first()
  await question.focus()
  await page.keyboard.press('Enter')
  assert.equal(await question.getAttribute('aria-expanded'), 'true')
  await page.keyboard.press('Enter')
  assert.equal(await question.getAttribute('aria-expanded'), 'false')
  report.interactions.push('Mobile menu, keyboard focus, Escape; shadcn accordion keyboard toggle')

  await page.getByRole('button', { name: 'Разобраться с задачей', exact: true }).click()
  for (const answer of ['Нужны обращения от клиентов', 'Одну услугу', 'Реклама', 'Оставить заявку', 'Только идея']) {
    await page.locator('.quiz-options').getByText(answer, { exact: true }).click()
    await page.locator('.quiz-next').click()
  }
  assert.match(await page.locator('#quiz-heading').innerText(), /Лендинг/)
  assert.equal(await page.locator('.quiz-contact').count(), 0)
  await page.keyboard.press('Escape')
  report.interactions.push('All five quiz steps, recommendation without requiring contact')

  await page.locator('#lead-method').selectOption('email')
  await page.locator('#lead-contact').fill('review@example.com')
  await page.locator('#lead-name').fill('Проверка интерфейса')
  await page.locator('#lead-consent').check()
  let payload
  await page.route('**/api/v1/leads', route => {
    payload = route.request().postDataJSON()
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' })
  })
  await page.locator('.form-submit').click()
  await page.locator('.form-success').waitFor()
  assert.equal(payload.contact, 'review@example.com')
  assert.equal(payload.method, 'email')
  report.interactions.push('shadcn Input v-model, contact selector, consent and submit success (API mocked; no real message sent)')
  assert.deepEqual(report.errors, [])
  await writeFile('test-results/design/report.json', JSON.stringify(report, null, 2))
  const violations = report.accessibility.flatMap(item => item.violations.map(v => ({ ...v, route: item.route, width: item.width })))
  console.log(JSON.stringify({ layouts: report.layouts.length, interactions: report.interactions, accessibilityViolations: violations, runtimeErrors: report.errors }, null, 2))
  assert.deepEqual(violations, [], 'Accessibility violations; see test-results/design/report.json')
} finally {
  await writeFile('test-results/design/report.json', JSON.stringify(report, null, 2))
  await browser.close()
}
