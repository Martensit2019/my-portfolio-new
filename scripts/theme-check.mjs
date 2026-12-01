import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3001'
const browser = await chromium.launch()
const report = { pages: [], accessibility: [], persistence: [], errors: [] }
await mkdir('test-results/themes', { recursive: true })
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  await context.addInitScript(() => {
    try { localStorage.setItem('as-analytics-consent-v1', JSON.stringify({ status: 'rejected', version: 1, chosenAt: new Date().toISOString() })) } catch { /* Sandboxed frames. */ }
  })
  const page = await context.newPage()
  page.on('pageerror', error => report.errors.push(error.message))
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.locator('.lead-form input[name="contact"]:enabled').first().waitFor()
  assert.equal(await page.locator('html').getAttribute('class'), 'dark')
  await page.getByRole('button', { name: 'Включить светлую тему' }).click()
  await page.waitForFunction(() => document.documentElement.classList.contains('light'), undefined, { timeout: 5000 })
  assert.equal(await page.locator('html').getAttribute('class'), 'light')
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await page.locator('html').getAttribute('class'), 'light')
  const serverResponse = await context.request.get(base)
  assert.match(await serverResponse.text(), /<html[^>]*class="light"/)
  report.persistence.push('Toggle, reload and SSR with saved light cookie')
  for (const theme of ['light', 'dark']) {
    await context.addCookies([{ name: 'portfolio-theme', value: theme, url: base }])
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 960 })
      for (const route of ['/', '/portfolio', '/portfolio/galochka', '/services/websites', '/for-agencies', '/contacts']) {
        const response = await page.goto(base + route, { waitUntil: 'networkidle' })
        assert.equal(response.status(), 200)
        assert.equal(await page.locator('html').getAttribute('class'), theme)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${theme} ${width} ${route}: overflow`)
        assert.equal(await page.getByRole('button', { name: theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему' }).count(), 1)
        if (width === 1440 || (width === 390 && route === '/')) {
          const result = await new AxeBuilder({ page }).analyze()
          report.accessibility.push({ theme, width, route, violations: result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })) })
        }
        if (route === '/' && [1440, 390].includes(width)) {
          await page.evaluate(async () => {
            document.querySelectorAll('img').forEach(img => { img.loading = 'eager' })
            await Promise.all([...document.images].map(img => img.decode().catch(() => {})))
            await document.fonts.ready
          })
          await page.screenshot({ path: `test-results/themes/${theme}-${width}.png`, fullPage: true })
          await page.locator('.hero').screenshot({ path: `test-results/themes/${theme}-hero-${width}.png` })
        }
        report.pages.push({ theme, width, route })
      }
    }
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.locator('#quiz').getByRole('button', { name: 'Разобраться с задачей' }).click()
    assert.ok(await page.locator('.quiz-dialog').evaluate(el => el.open))
    const result = await new AxeBuilder({ page }).analyze()
    report.accessibility.push({ theme, route: 'quiz-dialog', violations: result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })) })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Открыть меню' }).click()
    assert.ok(await page.locator('.mobile-dialog').evaluate(el => el.open))
    await page.keyboard.press('Escape')
  }
  await page.getByRole('button', { name: 'Включить светлую тему' }).focus()
  await page.keyboard.press('Enter')
  // Unhead applies reactive html attributes asynchronously after the key event.
  await page.waitForFunction(() => document.documentElement.classList.contains('light'))
  assert.equal(await page.locator('html').getAttribute('class'), 'light')
  assert.equal(await page.getByRole('button', { name: 'Включить тёмную тему' }).count(), 1)
  report.persistence.push('Keyboard toggle and dialogs in both themes')
  assert.deepEqual(report.errors, [])
  const violations = report.accessibility.filter(item => item.violations.length)
  console.log(JSON.stringify({ pages: report.pages.length, persistence: report.persistence, violations, errors: report.errors }, null, 2))
  assert.deepEqual(violations, [], 'See test-results/themes/report.json')
} finally {
  await writeFile('test-results/themes/report.json', JSON.stringify(report, null, 2))
  await browser.close()
}
