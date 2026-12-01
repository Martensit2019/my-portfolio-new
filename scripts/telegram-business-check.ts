import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, type Page } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { TELEGRAM_BUSINESS_LINKS as links } from '../app/data/site'
import { projects } from '../app/data/projects'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3127'
assert(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Local QA only')
const routes = ['/', '/contacts', '/services/websites', '/services/automation', '/for-agencies', '/portfolio', ...projects.map(project => `/portfolio/${project.slug}`), '/privacy', '/consent']
const marker = 'TG_PRIVATE_SYNTHETIC_7429'
const browser = await chromium.launch()
const results: string[] = []
await mkdir('test-results/telegram-business', { recursive: true })
async function checkLinks(page: Page) {
  for (const link of await page.locator('[data-telegram-source]').all()) {
    const source = await link.getAttribute('data-telegram-source') as keyof typeof links
    assert.equal(await link.getAttribute('href'), links[source])
    assert.equal(await link.getAttribute('target'), '_blank')
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    assert.equal(await link.getAttribute('referrerpolicy'), 'no-referrer')
    assert.ok((await link.innerText()).trim() || await link.getAttribute('aria-label'))
  }
  assert.equal(await page.locator('.site-footer [data-telegram-source="footer"]').count(), 1)
  assert.equal(await page.locator('a[href*="SpichakAndrey" i], a[href="https://t.me/Spichak_dev"]').count(), 0)
  assert.equal(await page.locator('a[href*="t.me"]').count(), await page.locator('[data-telegram-source]').count())
}
async function clickLocally(page: Page, selector: string) {
  const link = page.locator(selector).first()
  await link.evaluate(el => el.addEventListener('click', event => event.preventDefault(), { once: true }))
  await link.click()
}
try {
  for (const width of [1440, 390]) {
    for (const consent of ['rejected', 'accepted'] as const) {
      const context = await browser.newContext({ viewport: { width, height: 1000 } })
      await context.addInitScript(status => localStorage.setItem('as-analytics-consent-v1', JSON.stringify({ status, version: 1, chosenAt: new Date().toISOString() })), consent)
      const page = await context.newPage()
      const errors: string[] = [], outgoing: string[] = [], telegramRequests: string[] = [], consoleMessages: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => { consoleMessages.push(message.text()); if (/hydration/i.test(message.text())) errors.push(message.text()) })
      page.on('request', request => { outgoing.push(request.url()); if (/^https?:\/\/(?:[^/]+\.)?(?:t\.me|telegram\.org|telegram\.me)\//i.test(request.url())) telegramRequests.push(request.url()) })
      await page.route(/https?:\/\/(?:[^/]+\.)?(?:t\.me|telegram\.org|telegram\.me)\//, route => route.abort())
      await page.route('https://mc.yandex.ru/**', route => route.fulfill({ contentType: 'application/javascript', body: '/* Local analytics queue; no external traffic. */' }))
      await page.route('**/api/v1/consent', route => route.fulfill({ json: { version: 'tg-test-v1', content: 'Синтетическое согласие', isTest: true } }))
      let submitted = 0
      await page.route('**/api/v1/leads', route => { submitted++; return route.fulfill({ status: 503, json: { message: 'Синтетическая ошибка' } }) })
      // Every real route is checked at both widths. Analytics acceptance is checked on home.
      for (const path of consent === 'rejected' ? routes : ['/']) {
        const response = await page.goto(base + path, { waitUntil: 'networkidle' })
        assert.equal(response?.status(), 200, path)
        await checkLinks(page)
        assert.ok(!/SpichakAndrey/i.test(await response!.text()))
        const axe = await new AxeBuilder({ page }).include('[data-telegram-source]').analyze()
        assert.deepEqual(axe.violations, [], `Telegram accessibility: ${path}`)
        if (path === '/') {
          const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents()
          assert.ok(jsonLd.some(text => text.includes('https://t.me/Spichak_dev')))
          const footer = page.locator('.site-footer [data-telegram-source="footer"]')
          await footer.focus()
          assert.ok(await footer.evaluate(el => el === document.activeElement))
          await clickLocally(page, '.site-footer [data-telegram-source="footer"]')
          const goals = await page.evaluate(() => window.ym?.a?.filter(call => call[1] === 'reachGoal' && call[2] === 'telegram_click') || [])
          assert.equal(goals.length, consent === 'accepted' ? 1 : 0)
          if (consent === 'accepted') assert.deepEqual(goals[0]?.[3], { source: 'footer' })
          await page.screenshot({ path: `test-results/telegram-business/home-${width}-${consent}.png` })
        }
        results.push(`${width}/${consent} ${path}: SSR, hydrated links, footer, accessibility PASS`)
      }
      await page.goto(base + '/contacts?private=' + marker, { waitUntil: 'networkidle' })
      await page.locator('#lead-name').fill(marker)
      await page.locator('#lead-method').selectOption('email')
      await page.locator('#lead-contact').fill(`${marker}@example.test`)
      await page.locator('#lead-message').fill(marker)
      await checkLinks(page)
      await page.locator('#lead-consent').check()
      await page.locator('.form-submit').click()
      await page.locator('.lead-form .form-alternatives [data-telegram-source="contacts"]').waitFor()
      assert.equal(await page.locator('.form-error a').count(), 0)
      await checkLinks(page)
      await page.route('**/api/v1/leads', route => { submitted++; return route.fulfill({ json: { success: true } }) })
      await page.locator('.form-submit').click()
      await page.locator('.form-success').waitFor()
      assert.equal(await page.locator('.form-success a[href*="t.me"]').count(), 0)
      assert.equal(submitted, 2)
      await page.goto(base, { waitUntil: 'networkidle' })
      if (width === 390) {
        await page.getByRole('button', { name: 'Открыть меню', exact: true }).click()
        await page.locator('.mobile-dialog[open]').waitFor()
        assert.equal(await page.locator('.mobile-dialog a[href*="t.me"]').count(), 0)
        await page.getByRole('button', { name: 'Закрыть меню', exact: true }).click()
      }
      await page.getByRole('button', { name: 'Разобраться с задачей', exact: true }).click()
      for (const answer of ['Нужны обращения от клиентов', 'Одну услугу', 'Реклама', 'Оставить заявку', 'Только идея']) {
        await page.locator('.quiz-option').filter({ hasText: answer }).click()
        await page.locator('.quiz-next').click()
      }
      await page.locator('.quiz-result').waitFor()
      await page.locator('.quiz-next-step .button').click()
      await page.locator('#quiz-name').fill(marker)
      await page.locator('#quiz-method').selectOption('email')
      await page.locator('#quiz-contact').fill(`${marker}@example.test`)
      await checkLinks(page)
      await clickLocally(page, '.quiz-dialog [data-telegram-source="quiz"]')
      await page.route('**/api/v1/leads', route => route.fulfill({ status: 503, json: { message: 'Синтетическая ошибка' } }))
      await page.locator('#quiz-consent').check()
      await page.locator('.quiz-dialog .form-submit').click()
      await page.locator('.quiz-dialog .form-alternatives [data-telegram-source="quiz"]').waitFor()
      const quizAxe = await new AxeBuilder({ page }).include('.quiz-dialog [data-telegram-source]').analyze()
      assert.deepEqual(quizAxe.violations, [])
      await page.screenshot({ path: `test-results/telegram-business/quiz-${width}-${consent}.png` })
      await page.route('**/api/v1/leads', route => route.fulfill({ json: { success: true } }))
      await page.locator('.quiz-dialog .form-submit').click()
      await page.locator('.quiz-dialog .form-success').waitFor()
      assert.deepEqual(telegramRequests, [])
      assert.deepEqual(errors, [])
      assert.ok(!consoleMessages.some(message => message.includes(marker)))
      // The marker is present only in the deliberate local page query and mocked form POSTs.
      assert.ok(outgoing.filter(url => !url.startsWith(base)).every(url => !url.includes(marker)))
      const storage = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), window.ym?.a || [], document.cookie]))
      assert.ok(!storage.includes(marker))
      results.push(`${width}/${consent}: form + quiz synthetic fields, mocked error/success, consent, no Telegram requests/data leaks PASS`)
      await context.close()
    }
  }
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  const page = await noJs.newPage()
  await page.goto(base + '/contacts')
  await checkLinks(page)
  results.push('JavaScript disabled: contacts and footer native href PASS')
  await noJs.close()
  await writeFile('test-results/telegram-business/browser-results.json', JSON.stringify(results, null, 2))
  console.log(`${results.length} browser scenarios PASS; zero Telegram navigation or API requests`)
} finally { await browser.close() }
