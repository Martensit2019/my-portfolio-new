import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3011'
const disabledBase = process.env.TEST_DISABLED_BASE_URL || 'http://127.0.0.1:3012'
const key = 'as-analytics-consent-v1'
const browser = await chromium.launch()
const report = []
try {
  await mkdir('test-results', { recursive: true })
  async function visit(options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (/hydration/i.test(message.text())) errors.push(message.text()) })
    let requests = 0
    await context.route(/https:\/\/[^/]*yandex\.[^/]+\//, route => {
      requests++
      return route.fulfill({ contentType: 'application/javascript', body: '/* isolated Metrika test stub */' })
    })
    return { context, page, errors, requests: () => requests }
  }
  const disabled = await visit()
  await disabled.page.goto(disabledBase, { waitUntil: 'networkidle' })
  assert.equal(await disabled.page.locator('.cookie-notice').count(), 0)
  await disabled.page.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await disabled.page.getByText('Яндекс Метрика сейчас отключена:', { exact: false }).waitFor()
  assert.equal(await disabled.page.getByRole('button', { name: 'Принять все', exact: true }).count(), 0)
  assert.equal(disabled.requests(), 0)
  assert.deepEqual(disabled.errors, [])
  await disabled.context.close()
  report.push('No ID: no initial banner, no script, truthful footer settings')

  const mobile = await visit()
  await mobile.page.goto(base, { waitUntil: 'networkidle' })
  await mobile.page.locator('.cookie-notice').waitFor()
  for (const width of [320, 390, 768, 1440]) {
    await mobile.page.setViewportSize({ width, height: 1000 })
    assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const box = await mobile.page.locator('.cookie-notice').boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= width)
    for (const button of await mobile.page.locator('.cookie-actions button').all()) assert.ok((await button.boundingBox()).height >= 44)
    await mobile.page.screenshot({ path: 'test-results/cookie-' + width + '.png' })
  }
  const accessibility = await new AxeBuilder({ page: mobile.page }).include('.cookie-notice').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  assert.deepEqual(accessibility.violations, [])
  assert.equal(mobile.requests(), 0)
  await mobile.page.getByRole('button', { name: 'Только необходимые', exact: true }).click()
  await mobile.page.reload({ waitUntil: 'networkidle' })
  assert.equal(await mobile.page.locator('.cookie-notice').count(), 0)
  assert.equal(mobile.requests(), 0)
  await mobile.page.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  assert.equal(await mobile.page.locator('.cookie-notice').evaluate(el => el === document.activeElement), true)
  await mobile.page.keyboard.press('Escape')
  assert.equal(await mobile.page.getByRole('button', { name: 'Настройки cookie', exact: true }).evaluate(el => el === document.activeElement), true)
  await mobile.page.evaluate(key => localStorage.setItem(key, JSON.stringify({ status: 'accepted', version: 0, chosenAt: new Date().toISOString() })), key)
  await mobile.page.reload({ waitUntil: 'networkidle' })
  await mobile.page.locator('.cookie-notice').waitFor()
  assert.equal(mobile.requests(), 0)
  assert.deepEqual(mobile.errors, [])
  await mobile.context.close()
  report.push('320/390/768/1440: no overflow, readable banner, 44px targets; rejection reload; keyboard focus; old version rejected')

  const blocked = await visit()
  await blocked.context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError') } })
  })
  await blocked.page.goto(base, { waitUntil: 'networkidle' })
  await blocked.page.locator('.cookie-notice').waitFor()
  assert.equal(blocked.requests(), 0)
  await blocked.page.getByRole('button', { name: 'Принять все', exact: true }).click()
  await blocked.page.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'init'))
  await blocked.page.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await blocked.page.getByRole('button', { name: 'Только необходимые', exact: true }).click()
  await blocked.page.reload({ waitUntil: 'networkidle' })
  await blocked.page.locator('.cookie-notice').waitFor()
  assert.equal(blocked.requests(), 1)
  assert.deepEqual(blocked.errors, [])
  await blocked.context.close()
  report.push('Blocked localStorage: explicit in-memory consent only, no restored consent, no errors')

  const race = await visit()
  let release
  await race.context.unrouteAll()
  await race.context.route('https://mc.yandex.ru/**', async route => {
    await new Promise(resolve => { release = resolve })
    await route.fulfill({ contentType: 'application/javascript', body: '/* delayed stub */' })
  })
  await race.page.goto(base, { waitUntil: 'networkidle' })
  await race.page.getByRole('button', { name: 'Принять все', exact: true }).click()
  await race.page.waitForFunction(() => !!document.querySelector('script[src*="mc.yandex"]'))
  await race.page.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await race.page.getByRole('button', { name: 'Только необходимые', exact: true }).click()
  assert.ok(release)
  release()
  await race.page.waitForLoadState('networkidle')
  assert.equal(await race.page.evaluate(() => window.ym?.a?.some(call => call[1] === 'init') || false), false)
  await race.context.close()
  report.push('Refusal during script download prevents initialization')

  const tabs = await visit()
  await tabs.page.goto(base, { waitUntil: 'networkidle' })
  await tabs.page.getByRole('button', { name: 'Принять все', exact: true }).click()
  await tabs.page.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'init'))
  const second = await tabs.context.newPage()
  await second.goto(base, { waitUntil: 'networkidle' })
  await second.getByRole('button', { name: 'Настройки cookie', exact: true }).click()
  await second.getByRole('button', { name: 'Только необходимые', exact: true }).click()
  await tabs.page.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'destruct'))
  assert.equal(await tabs.page.locator('.cookie-notice').count(), 0)
  await second.evaluate(() => localStorage.clear())
  await tabs.page.locator('.cookie-notice').waitFor()
  assert.deepEqual(tabs.errors, [])
  await tabs.context.close()
  report.push('Cross-tab rejection stops active counter; clearing storage restores unknown')
  await writeFile('test-results/cookie-edge-report.json', JSON.stringify(report, null, 2))
  console.log(report.join('\n'))
} finally { await browser.close() }
