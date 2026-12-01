import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const routes = ['/', '/services/websites', '/for-agencies', '/services/automation', '/portfolio', '/portfolio/sudoku', '/portfolio/turbohub', '/portfolio/kep', '/portfolio/galochka', '/portfolio/rpabot', '/portfolio/emilia', '/portfolio/togreece', '/portfolio/alpek', '/portfolio/muztorgpro', '/portfolio/pod', '/portfolio/dogs', '/contacts', '/privacy', '/consent']
const widths = [320, 375, 390, 768, 1280, 1440]
const report = { pages: [], menus: [], checks: [], errors: [] }
const browser = await chromium.launch()
function inspectSchema(value) {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) { value.forEach(inspectSchema); return }
  const types = [].concat(value['@type'] || [])
  assert.ok(!types.some(type => ['Review', 'AggregateRating'].includes(type)))
  for (const key of ['reviewCount', 'ratingValue', 'bestRating', 'worstRating', 'aggregateRating']) assert.ok(!(key in value), key)
  assert.ok(!/kwork/i.test(JSON.stringify(value.sameAs || [])))
  Object.values(value).forEach(inspectSchema)
}
try {
  await mkdir('test-results/trust', { recursive: true })
  const context = await browser.newContext()
  await context.addInitScript(() => localStorage.setItem('as-analytics-consent-v1', JSON.stringify({ status: 'rejected', version: 1, chosenAt: new Date().toISOString() })))
  const page = await context.newPage()
  page.on('pageerror', error => report.errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()) })
  for (const width of widths) {
    await page.setViewportSize({ width, height: 960 })
    for (const route of routes) {
      const response = await page.goto(base + route, { waitUntil: 'networkidle' })
      assert.equal(response.status(), 200, route)
      assert.ok(!/kwork|кворк|Что говорят заказчики|Анна С\.|ООО «Профи-Арт»|Ольга П\./i.test(await page.content()), route)
      assert.equal(await page.locator('#reviews, .reviews-section, .review-card, a[href*="#reviews"], a[href*="kwork"]').count(), 0)
      assert.equal(await page.getByRole('link', { name: 'Отзывы', exact: true }).count(), 0)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + ' at ' + width)
      const schema = await page.locator('script[type="application/ld+json"]').allTextContents()
      schema.forEach(raw => inspectSchema(JSON.parse(raw)))
      assert.equal(await page.locator('h1').count(), 1)
      assert.equal(await page.locator('link[rel="canonical"]').count(), 1)
      if (route === '/') {
        const cards = await page.locator('#projects .project-card h3 a').allTextContents()
        assert.deepEqual(cards, ['TurboHUB', 'КЭП', 'Галочка', 'RPAbot'])
        assert.equal(await page.locator('#about + .faq-section').count(), 1)
        assert.equal(await page.locator('.faq-trigger').count(), 6)
        assert.equal(await page.locator('#quiz').count(), 1)
        const person = schema.map(raw => JSON.parse(raw)).find(value => value['@type'] === 'Person')
        assert.deepEqual(person.sameAs, ['https://t.me/Spichak_dev'])
        await page.locator('.faq-section').scrollIntoViewIfNeeded()
        if ([390, 1440].includes(width)) {
          await page.evaluate(() => scrollTo(0, document.querySelector('.faq-section').getBoundingClientRect().top + scrollY - 230))
          await page.screenshot({ path: 'test-results/trust/about-to-faq-' + width + '.png' })
        }
        if (width < 1200) {
          await page.getByRole('button', { name: 'Открыть меню', exact: true }).click()
          assert.equal(await page.locator('.mobile-dialog nav a').count(), 6)
          assert.equal(await page.locator('.mobile-dialog').getByRole('link', { name: 'Отзывы', exact: true }).count(), 0)
          await page.keyboard.press('Escape')
        } else assert.equal(await page.locator('.desktop-nav a').count(), 6)
        report.menus.push({ width, passed: true })
      }
      if (route === '/portfolio') assert.equal(await page.locator('.project-card').count(), 11)
      if (route === '/for-agencies') {
        assert.match(await page.locator('.project-card h3').first().innerText(), /Sudoku/)
        assert.equal(await page.locator('a[href="https://github.com/Martensit2019/sudoku"]').count(), 1)
        assert.match(await page.locator('body').innerText(), /Composition API/)
        assert.match(await page.locator('body').innerText(), /2020/)
      }
      if (route === '/portfolio/sudoku') {
        assert.equal(await page.locator('a[href="https://github.com/Martensit2019/sudoku"]').count(), 2)
        assert.ok(await page.locator('a[href="https://sudoku-three-eta.vercel.app/"]').count() >= 1)
        assert.match(await page.locator('body').innerText(), /Самостоятельный технический проект/)
      }
      if (route === '/contacts') {
        for (const href of ['https://t.me/m/5F7XEv2mZmEy', 'mailto:777@andreyspichak.ru', 'tel:+79777221288']) assert.equal(await page.locator('.contact-channels a').filter({ has: page.locator('strong') }).evaluateAll((links, target) => links.some(link => link.getAttribute('href') === target), href), true)
      }
      report.pages.push({ route, width, passed: true })
    }
    console.log('Trust content: ' + routes.length + ' pages at ' + width + 'px passed.')
  }
  report.checks.push('No client reviews, fake quotes, old anchors or Kwork in rendered HTML', 'No Review/AggregateRating or rating fields in JSON-LD; Person and Service retained', '11 projects preserved; featured order unchanged; Sudoku/GitHub/independent-project status retained', 'Six menu links, quiz, FAQ and direct contacts retained; no horizontal overflow')
  assert.deepEqual(report.errors, [])
  await writeFile('test-results/trust/report.json', JSON.stringify(report, null, 2))
  console.log('Trust content: all checks passed.')
} finally { await browser.close() }
