import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3001'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await mockLeadConsent(page);
  let requests = 0
  await page.route('https://mc.yandex.ru/**', route => { requests++; return route.fulfill({ contentType: 'application/javascript', body: '/* Analytics is mocked; the queue records calls without sending visits. */' }) })
  await page.goto(base + '/?email=private-test@example.com#private-fragment', { waitUntil: 'networkidle' })
  assert.equal(requests, 0)
  await page.getByRole('button', { name: 'Только необходимые' }).click()
  assert.equal(requests, 0)
  await page.getByRole('button', { name: 'Настройки cookie' }).click()
  await page.getByRole('button', { name: 'Принять все', exact: true }).click()
  await page.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'init'))
  assert.deepEqual(await page.evaluate(() => {
    const record = JSON.parse(localStorage.getItem('as-analytics-consent-v1'))
    return [record.status, record.version, Number.isFinite(Date.parse(record.chosenAt))]
  }), ['accepted', 1, true])
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.ym?.a?.some(call => call[1] === 'init'))
  assert.equal(await page.locator('.cookie-notice').count(), 0)
  assert.equal(await page.evaluate(() => window.ym.a.filter(call => call[1] === 'hit').length), 1)
  const requestsAfterReload = requests
  const goals = () => page.evaluate(() => window.ym.a.filter(call => call[1] === 'reachGoal').map(call => call[2]))
  const home = async () => { await page.locator('.site-header .brand').click(); await page.waitForURL(base + '/') }
  await page.locator('[data-event="hero_cta_click"]').click()
  await page.waitForURL('**/contacts?service=websites#brief')
  await page.locator('#lead-method').selectOption('email')
  await page.locator('#lead-name').fill('Проверка аналитики')
  await page.locator('#lead-contact').fill('analytics-test@example.com')
  await page.locator('#lead-consent').check()
  await page.route('**/api/v1/leads', route => route.fulfill({ status: 502, contentType: 'application/json', body: '{"message":"Тестовая ошибка"}' }))
  await page.locator('.form-submit').click()
  await page.locator('.form-error').waitFor()
  assert.ok(!(await goals()).includes('lead_submit_success'))
  await page.unroute('**/api/v1/leads')
  await page.route('**/api/v1/leads', route => route.fulfill({ contentType: 'application/json', body: '{"success":true}' }))
  await page.locator('.form-submit').click()
  await page.locator('.form-success').waitFor()
  await home()
  for (const [cta, key] of [['Обсудить сайт', 'websites'], ['Оценить задачу', 'frontend'], ['Обсудить бота', 'telegram']]) {
    await page.locator('#services').getByRole('link', { name: cta, exact: true }).click()
    await page.waitForURL(`**/contacts?service=${key}#brief`)
    await home()
  }
  await page.locator('.desktop-nav').getByRole('link', { name: 'Проекты', exact: true }).click()
  await page.waitForURL('**/portfolio')
  await page.locator('.project-card h3 a').first().click()
  await page.waitForURL('**/portfolio/turbohub')
  await page.waitForFunction(() => window.ym.a.some(call => call[2] === 'portfolio_case_view'))
  assert.equal((await goals()).filter(event => event === 'portfolio_case_view').length, 1)
  await home()
  await page.getByRole('button', { name: 'Разобраться с задачей', exact: true }).click()
  for (const choice of ['Нужны обращения от клиентов', 'Одну услугу', 'Реклама', 'Оставить заявку', 'Только идея']) {
    await page.locator('.quiz-option').filter({ hasText: choice }).click()
    await page.locator('.quiz-next').click()
  }
  await page.locator('.quiz-result').waitFor()
  await page.getByRole('button', { name: 'Изменить ответы', exact: true }).click()
  await page.locator('.quiz-next').click()
  assert.equal((await goals()).filter(event => event === 'quiz_complete').length, 1)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.quiz-dialog').open)
  const telegram = page.locator('.site-footer [data-telegram-source="footer"]')
  await telegram.evaluate(el => el.addEventListener('click', event => event.preventDefault(), { once: true }))
  await telegram.click()
  const calls = await page.evaluate(() => window.ym.a)
  const events = calls.filter(call => call[1] === 'reachGoal')
  const hits = calls.filter(call => call[1] === 'hit')
  assert.ok(hits.every(call => !call[2].includes('?') && !call[2].includes('#')))
  assert.ok(hits.every((call, index) => index === 0 || call[2] !== hits[index - 1][2]))
  assert.ok(!JSON.stringify(calls).includes('private-test@example.com'))
  const options = calls.find(call => call[1] === 'init')[2]
  for (const name of ['webvisor', 'clickmap', 'trackLinks', 'trackHash', 'ecommerce', 'sendTitle', 'accurateTrackBounce']) assert.equal(options[name], false)
  assert.equal(options.defer, true)
  assert.equal(options.disableYtm, true)
  const expected = ['hero_cta_click', 'service_websites_click', 'service_frontend_click', 'service_telegram_click', 'portfolio_case_view', 'quiz_start', 'quiz_complete', 'lead_form_open', 'lead_submit_success', 'lead_submit_error', 'telegram_click']
  for (const event of expected) assert.ok(events.some(call => call[2] === event), event)
  assert.ok(events.every(call => call[2] === 'telegram_click' ? call.length === 4 && JSON.stringify(call[3]) === JSON.stringify({source:'footer'}) : call.length === 3 && typeof call[2] === 'string'))
  assert.ok(!JSON.stringify(events).includes('analytics-test@example.com'))
  assert.ok(!JSON.stringify(events).includes('Проверка аналитики'))
  assert.equal(calls.filter(call => call[1] === 'init').length, 1)
  assert.equal(requests, requestsAfterReload)
  await page.evaluate(() => {
    localStorage.setItem('_ym_uid', 'test')
    sessionStorage.setItem('_ym_retryReqs', 'test')
    localStorage.setItem('unrelated-setting', 'keep')
    document.cookie = '_ym_uid=test; Path=/'
  })
  await page.getByRole('button', { name: 'Настройки cookie' }).click()
  await page.getByRole('button', { name: 'Только необходимые' }).click()
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem('_ym_uid'), sessionStorage.getItem('_ym_retryReqs'), document.cookie.includes('_ym_uid='), localStorage.getItem('unrelated-setting')]), [null, null, false, 'keep'])
  const countBefore = (await goals()).length
  await telegram.evaluate(el => el.addEventListener('click', event => event.preventDefault(), { once: true }))
  await telegram.click()
  assert.equal((await goals()).length, countBefore)
  assert.ok(await page.evaluate(() => window.ym.a.some(call => call[1] === 'destruct')))
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(requests, requestsAfterReload)
  assert.equal(await page.locator('script[src*="mc.yandex"]').count(), 0)
  assert.equal(await page.locator('.cookie-notice').count(), 0)
  // A rejection never blocks the independent lead consent or delivery.
  await page.goto(base + '/contacts')
  await page.route('**/api/v1/leads', route => route.fulfill({ contentType: 'application/json', body: '{"success":true}' }))
  await page.locator('#lead-method').selectOption('email')
  await page.locator('#lead-contact').fill('rejected@example.com')
  await page.locator('.form-submit').click()
  await page.locator('#lead-error-consent').waitFor()
  await page.locator('#lead-consent').check()
  await page.locator('.form-submit').click()
  await page.locator('.form-success').waitFor()
  assert.equal(requests, requestsAfterReload)
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.cookie-notice').waitFor()
  assert.equal(requests, requestsAfterReload)
  await writeFile('test-results/analytics-report.json', JSON.stringify({ consentBeforeLoad: true, requests, expected, noPersonalDataInGoals: true, successOnlyAfterApi: true, revoked: true, externalApi: 'mocked' }, null, 2))
  console.log('Analytics: all 11 requested events, consent, rejection, no PII, no duplicated init and revocation passed.')
} finally { await browser.close() }
