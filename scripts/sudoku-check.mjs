import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch()
const report = { pages: [], interactions: [], errors: [] }
try {
  const page = await browser.newPage()
  page.on('pageerror', error => report.errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('as-analytics-consent', 'rejected'))
  for (const width of [320, 375, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 960 })
    for (const route of ['/portfolio', '/portfolio/sudoku', '/for-agencies']) {
      const response = await page.goto(base + route, { waitUntil: 'networkidle' })
      assert.equal(response.status(), 200)
      await page.evaluate(async () => {
        document.querySelectorAll('img').forEach(img => { img.loading = 'eager' })
        await Promise.all([...document.images].map(img => img.decode()))
        await document.fonts.ready
      })
      assert.equal(await page.locator('h1').count(), 1)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${route} overflows at ${width}px`)
      if (route === '/for-agencies') assert.match(await page.locator('.project-card').first().innerText(), /Sudoku/)
      if (route === '/portfolio/sudoku') {
        assert.equal(await page.title(), 'Sudoku на Vue 3 и TypeScript — кейс Андрея Спичака')
        assert.match(await page.locator('link[rel="canonical"]').getAttribute('href'), /\/portfolio\/sudoku$/)
        assert.match(await page.locator('meta[property="og:image"]').getAttribute('content'), /\/projects\/sudoku.webp$/)
        assert.equal(await page.locator('iframe').count(), 0)
        for (const link of await page.locator('.case-demo-actions a, .case-result-actions a').all()) {
          assert.equal(await link.getAttribute('target'), '_blank')
          assert.match(await link.getAttribute('rel'), /noopener/)
        }
      }
      if ([320, 390, 1440].includes(width) && route === '/portfolio/sudoku') await page.screenshot({ path: `test-results/sudoku-case-${width}.png`, fullPage: true })
      report.pages.push({ route, width, status: response.status(), images: 'ok', overflow: false })
    }
  }
  await page.goto(base + '/portfolio', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Веб-приложения' }).click()
  assert.equal(await page.locator('.project-card').count(), 1)
  await page.getByRole('link', { name: 'Смотреть кейс', exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.waitForURL('**/portfolio/sudoku')
  await page.getByRole('link', { name: 'Вернуться к каталогу проектов' }).click()
  await page.waitForURL('**/portfolio')
  await page.getByRole('button', { name: 'Ранние работы' }).click()
  assert.equal(await page.locator('.project-card').count(), 6)
  assert.equal(await page.locator('.project-card').filter({ hasText: 'Sudoku' }).count(), 0)
  await page.getByRole('button', { name: 'Актуальные проекты' }).click()
  assert.equal(await page.locator('.project-card').count(), 5)
  await page.getByRole('button', { name: 'Все проекты' }).click()
  assert.equal(await page.locator('.project-card').count(), 11)
  report.interactions.push('App/current/archive/all filters; keyboard case navigation and catalogue return')
  const sitemap = await page.request.get(base + '/sitemap.xml')
  assert.ok((await sitemap.text()).includes('/portfolio/sudoku</loc>'))
  for (const route of ['/', '/services/websites', '/services/automation']) {
    await page.goto(base + route, { waitUntil: 'networkidle' })
    assert.equal(await page.locator('.project-card').filter({ hasText: 'Sudoku' }).count(), 0)
  }
  report.interactions.push('Sitemap includes Sudoku; commercial selections unchanged')
  for (const url of ['https://sudoku-three-eta.vercel.app/', 'https://github.com/Martensit2019/sudoku']) {
    assert.equal((await page.request.get(url)).status(), 200)
  }
  report.interactions.push('Live demo and GitHub respond with HTTP 200')
  assert.deepEqual(report.errors, [])
  await writeFile('test-results/sudoku-check.json', JSON.stringify(report, null, 2))
  console.log(`Sudoku: ${report.pages.length} responsive page checks and all integration checks passed`)
} finally {
  await browser.close()
}
