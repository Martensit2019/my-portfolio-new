import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch()
const context = await browser.newContext()
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const expected = ['TurboHUB', 'КЭП', 'Галочка', 'RPAbot']
const slugs = ['turbohub', 'kep', 'galochka', 'rpabot']
const results = []
try {
  for (const width of [1440, 1280, 768, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 960 })
    for (const route of ['/', '/portfolio', ...slugs.map(slug => `/portfolio/${slug}`)]) {
      const response = await page.goto(`http://127.0.0.1:3000${route}`, { waitUntil: 'networkidle' })
      assert.equal(response.status(), 200)
      await page.evaluate(async () => {
        document.querySelectorAll('img').forEach(img => { img.loading = 'eager' })
        await Promise.all([...document.images].map(img => img.decode().catch(() => {})))
      })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.equal(await page.evaluate(() => [...document.images].filter(img => !img.naturalWidth).length), 0)
      if (route === '/' || route === '/portfolio') {
        assert.deepEqual((await page.locator('.project-card h3').allTextContents()).slice(0, 4), expected)
        assert.equal(await page.locator('.project-card').count(), route === '/' ? 8 : 10)
        if (route === '/') assert.equal(await page.locator('.count-badge').textContent(), '10')
        if (route === '/' && [1440, 390].includes(width)) {
          await page.locator('#projects').scrollIntoViewIfNeeded()
          await page.locator('#projects').screenshot({ path: `test-results/featured-projects-${width}.png` })
        }
      } else {
        assert.equal(await page.locator('h1').textContent(), expected[slugs.indexOf(route.split('/').pop())])
        assert.ok((await page.getByRole('link', { name: 'Открыть демо' }).getAttribute('href')).startsWith('https://'))
        assert.ok(!(await page.locator('.case-disclaimer').textContent()).includes('архивная'))
      }
      results.push({ route, width, status: 'passed' })
    }
  }
  await page.goto('http://127.0.0.1:3000/portfolio', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Лендинги' }).click()
  assert.equal(await page.locator('.project-card').count(), 6)
  assert.deepEqual((await page.locator('.project-card h3').allTextContents()).slice(0, 4), expected)
  const sitemap = await context.request.get('http://127.0.0.1:3000/sitemap.xml')
  const xml = await sitemap.text()
  for (const slug of slugs) assert.ok(xml.includes(`/portfolio/${slug}`))
  assert.deepEqual(errors, [])
  await writeFile('test-results/featured-projects-report.json', JSON.stringify(results, null, 2))
  console.log('36 layout checks passed; first four projects, 8 featured / 10 total, filters, demo links and sitemap verified.')
} finally { await browser.close() }
