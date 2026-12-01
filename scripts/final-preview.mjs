import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  await context.addInitScript(() => localStorage.setItem('as-analytics-consent', 'rejected'))
  const page = await context.newPage();
await mockLeadConsent(page);
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('http://127.0.0.1:3001/', { waitUntil: 'networkidle' })
  await page.screenshot({ path: 'test-results/preview-desktop.png' })
  await page.setViewportSize({ width: 390, height: 1000 })
  await page.screenshot({ path: 'test-results/preview-mobile.png' })
  await page.locator('#brief').scrollIntoViewIfNeeded()
  await page.waitForTimeout(700)
  await page.locator('#lead-name').fill('Тест')
  await page.locator('#lead-contact').fill('@test_user')
  await page.locator('input[name="consent"]').check()
  await page.route('**/api/v1/leads', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) }))
  await page.locator('.lead-form button[type="submit"]').click()
  await page.waitForSelector('.form-success')
  assert.equal(new URL(page.url()).search, '')
  console.log('Home form hydrates on visibility and submits with a mocked API. Final previews saved.')
} finally { await browser.close() }
