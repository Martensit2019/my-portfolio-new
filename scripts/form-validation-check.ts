import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, type Page } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { TELEGRAM_BUSINESS_LINKS, site } from '../app/data/site'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3141'
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Local tests only')
const marker = 'UX_SYNTHETIC_7429'
const browser = await chromium.launch()
const results: string[] = []
await mkdir('test-results/form-validation', { recursive: true })
async function openQuiz(page: Page) {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Разобраться с задачей', exact: true }).click()
  for (const answer of ['Нужны обращения от клиентов', 'Одну услугу', 'Реклама', 'Оставить заявку', 'Только идея']) {
    await page.locator('.quiz-option').filter({ hasText: answer }).click(); await page.locator('.quiz-next').click()
  }
  await page.locator('.quiz-next-step .button').click()
}
try {
  for (const width of [1440, 768, 390]) for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
    await context.addCookies([{ name: 'portfolio-theme', value: theme, url: base }])
    await context.addInitScript(() => localStorage.setItem('as-analytics-consent-v1', JSON.stringify({ status: 'rejected', version: 1, chosenAt: new Date().toISOString() })))
    const page = await context.newPage(), requests: { body: unknown; key: string | undefined }[] = [], external: string[] = [], consoleMessages: string[] = []
    page.on('console', message => consoleMessages.push(message.text()))
    page.on('pageerror', error => consoleMessages.push('PAGE_ERROR ' + error.message))
    await context.route(url => url.origin !== new URL(base).origin, route => { external.push(route.request().url()); return route.abort() })
    let response: { status: number; code?: string; fields?: Record<string, string>; abort?: boolean; delay?: number } = { status: 503 }
    await page.route('**/api/v1/leads', async route => {
      requests.push({ body: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] })
      const current = { ...response }
      if (current.abort) { await route.abort('failed'); return }
      if (current.delay) await new Promise(resolve => setTimeout(resolve, current.delay))
      await route.fulfill({ status: current.status, json: current.status === 200 ? { success: true } : { message: 'SQL secret infrastructure', data: { code: current.code, fields: current.fields } } }).catch(() => {})
    })
    await page.goto(base + '/contacts', { waitUntil: 'networkidle' })
    const form = page.locator('#brief .lead-form')
    const clickSubmit = async () => { await form.locator('.form-submit').click(); await page.waitForFunction(() => document.querySelector('#brief form')?.getAttribute('aria-busy') === 'false') }
    const noErrorLinks = async () => assert.equal(await form.locator('.form-error a, .field-error a').count(), 0)
    const noAlternatives = async () => assert.equal(await form.locator('.form-alternatives').count(), 0)
    await page.locator('#lead-name').fill(marker)
    await page.locator('#lead-method').selectOption('email')
    await page.locator('#lead-contact').fill(`${marker}@example.test`)
    await page.locator('#lead-message').fill(marker)
    await clickSubmit()
    assert.equal(requests.length, 0)
    assert.equal(await page.locator('#lead-consent').getAttribute('aria-invalid'), 'true')
    assert.ok(await page.locator('#lead-consent').evaluate(el => el === document.activeElement))
    assert.equal(await form.locator('.form-error').count(), 0)
    assert.equal(await form.locator('[role="alert"]').count(), 1)
    assert.equal(await page.locator('#lead-contact').inputValue(), `${marker}@example.test`)
    await noErrorLinks(); await noAlternatives()
    await form.screenshot({ path: `test-results/form-validation/after-${theme}-${width}.png` })
    assert.deepEqual((await new AxeBuilder({ page }).include('#brief').analyze()).violations, [])
    await page.locator('#lead-consent').check()
    await page.locator('#lead-error-consent').waitFor({ state: 'detached' })
    await page.locator('#lead-method').selectOption('telegram')
    for (const [method, text] of [['email', 'адрес электронной почты'], ['telegram', 'контакт в Telegram'], ['phone', 'номер телефона'], ['max', 'профиль MAX']]) {
      await page.locator('#lead-method').selectOption(method!)
      assert.equal(await page.locator('#lead-contact').inputValue(), '')
      assert.equal(await page.locator('#lead-error-contact').count(), 0)
      await page.locator('#lead-contact').fill('x'); await clickSubmit()
      assert.ok((await page.locator('#lead-error-contact').innerText()).includes(text!))
      assert.ok(await page.locator('#lead-contact').evaluate(el => el === document.activeElement))
      await noAlternatives(); await noErrorLinks()
    }
    assert.equal(requests.length, 0)
    await page.locator('#lead-method').selectOption('email')
    await page.locator('#lead-name').fill('x')
    await page.locator('#lead-consent').uncheck()
    await clickSubmit()
    assert.ok(await page.locator('#lead-name').evaluate(el => el === document.activeElement))
    assert.equal(await form.locator('.field-error').count(), 3)
    assert.equal(await form.locator('.form-error').innerText(), 'Проверьте отмеченные поля')
    await page.locator('#lead-name').fill(marker)
    await page.locator('#lead-contact').fill(`${marker}@example.test`)
    await page.locator('#lead-consent').check()
    await form.locator('.form-error').waitFor({ state: 'detached' })
    await form.locator('.field-error').waitFor({ state: 'detached' })
    for (const status of [400, 401, 403, 409, 422, 429, 500, 502, 503, 504]) {
      response = { status, code: status === 422 ? 'VALIDATION' : status === 409 ? 'IDEMPOTENCY_CONFLICT' : undefined, fields: status === 422 ? { contact: 'SQL secret infrastructure' } : undefined }
      await clickSubmit()
      await noErrorLinks()
      assert.ok(!(await form.innerText()).includes('SQL secret'))
      if (status >= 500) {
        const alternatives = form.locator('.form-alternatives')
        await alternatives.waitFor()
        assert.equal(await alternatives.locator('[data-telegram-source="contacts"]').getAttribute('href'), TELEGRAM_BUSINESS_LINKS.contacts)
        assert.equal(await alternatives.locator('a[href^="mailto:"]').getAttribute('href'), `mailto:${site.email}`)
        assert.ok(!JSON.stringify(await alternatives.locator('a').evaluateAll(nodes => nodes.map(node => node.href))).includes(marker))
        assert.ok(await form.locator('.form-error').evaluate(el => el === document.activeElement))
      } else await noAlternatives()
      assert.equal(await page.locator('#lead-message').inputValue(), marker)
      if (status === 422) {
        assert.equal(await form.locator('.form-error').count(), 0)
        await page.locator('#lead-contact').fill(`${marker}_fixed@example.test`)
        await page.locator('#lead-error-contact').waitFor({ state: 'detached' })
      }
    }
    response = { status: 503, abort: true }
    await clickSubmit(); await form.locator('.form-alternatives').waitFor()
    assert.match(await form.locator('.form-error').innerText(), /подтвердить|соединение/i)
    if (width === 1440 && theme === 'light') {
      response = { status: 200, delay: 21000 }
      await clickSubmit()
      assert.match(await form.locator('.form-error').innerText(), /подтвердить|время/i)
    }
    // Retry an unchanged payload: same key, one pending request, success clears old state.
    response = { status: 503 }; await clickSubmit()
    const previousKey = requests.at(-1)!.key, previousCount = requests.length
    response = { status: 200, delay: 300 }
    await form.locator('.form-submit').click()
    assert.equal(await form.locator('.form-submit').isDisabled(), true)
    assert.equal(await page.locator('#lead-contact').isDisabled(), true)
    await page.locator('.form-success').waitFor()
    assert.equal(requests.length, previousCount + 1)
    assert.equal(requests.at(-1)!.key, previousKey)
    await page.getByRole('button', { name: 'Вернуться к форме', exact: true }).click()
    assert.equal(await page.locator('#lead-contact').inputValue(), '')
    assert.equal(await page.locator('#lead-consent').isChecked(), false)
    assert.equal(await form.locator('.form-error, .field-error, .form-alternatives').count(), 0)
    await page.locator('#lead-contact').fill(`${marker}@example.test`); await page.locator('#lead-consent').check()
    response = { status: 409, code: 'CONSENT_OUTDATED' }
    await page.route('**/api/v1/consent', route => route.fulfill({ json: { version: 'ux-new-version', content: 'Синтетический новый документ', isTest: true } }))
    await clickSubmit()
    assert.equal(await page.locator('#lead-consent').isChecked(), false)
    assert.match(await page.locator('#lead-error-consent').innerText(), /новую редакцию/)
    await noAlternatives()
    await page.locator('#lead-consent').check(); await page.locator('#lead-error-consent').waitFor({ state: 'detached' })
    if (width === 1440 && theme === 'light') {
      await page.route('**/api/v1/consent', route => route.fulfill({ status: 503, json: { message: 'Synthetic unavailable document' } }))
      response = { status: 409, code: 'CONSENT_OUTDATED' }; await clickSubmit()
      assert.equal(await page.locator('#lead-consent').isDisabled(), true)
      await noAlternatives()
      await page.route('**/api/v1/consent', route => route.fulfill({ json: { version: 'ux-recovered', content: 'Синтетический восстановленный документ', isTest: true } }))
      await page.getByRole('button', { name: 'Повторить загрузку документа' }).click()
      await page.locator('#lead-consent:enabled').waitFor()
      assert.equal(await page.locator('#lead-consent').isChecked(), false)
    }
    await openQuiz(page)
    const quizForm = page.locator('.quiz-dialog form')
    await page.locator('#quiz-method').selectOption('email')
    await page.locator('#quiz-contact').fill(`${marker}@example.test`)
    const beforeQuiz = requests.length
    await quizForm.locator('.form-submit').click()
    assert.equal(requests.length, beforeQuiz)
    assert.equal(await quizForm.locator('.form-error').count(), 0)
    assert.ok(await page.locator('#quiz-consent').evaluate(el => el === document.activeElement))
    await page.locator('#quiz-consent').check()
    response = { status: 503 }; await quizForm.locator('.form-submit').click()
    await quizForm.locator('.form-alternatives').waitFor()
    assert.equal(await quizForm.locator('.form-error a').count(), 0)
    assert.equal(await quizForm.locator('.form-alternatives [data-telegram-source="quiz"]').getAttribute('href'), TELEGRAM_BUSINESS_LINKS.quiz)
    assert.equal(await quizForm.locator('a[href^="mailto:"]').getAttribute('href'), `mailto:${site.email}`)
    assert.deepEqual((await new AxeBuilder({ page }).include('.quiz-dialog').analyze()).violations, [])
    await quizForm.screenshot({ path: `test-results/form-validation/server-${theme}-${width}.png` })
    response = { status: 200 }; await quizForm.locator('.form-submit').click()
    await page.locator('.quiz-dialog .form-success').waitFor()
    assert.ok(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    assert.deepEqual(external, [])
    assert.ok(!consoleMessages.some(text => text.includes(marker) || text.includes('PAGE_ERROR') || /hydration/i.test(text)))
    const storage = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]))
    assert.ok(!storage.includes(marker))
    results.push(`${theme}/${width}: validation, focus, contacts, HTTP matrix, network, idempotency/retry, consent refresh, quiz, a11y, no PII leaks PASS`)
    console.log(results.at(-1))
    await context.close()
  }
  await writeFile('test-results/form-validation/browser-results.json', JSON.stringify(results, null, 2))
} finally { await browser.close() }
