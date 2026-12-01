import { chromium } from 'playwright'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'

for (const width of [480, 960]) {
  await sharp('public/projects/galochka.webp').resize(width).webp({ quality: 82 }).toFile(`public/projects/galochka-${width}.webp`)
}
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  await page.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort())
  const url = 'https://kapp2.turbohub.website/'
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 })
  if (response?.status() !== 200) throw new Error('The KEP website could not be loaded.')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1500)
  const cookieButton = page.getByRole('button', { name: /^(Принять|Понятно|Хорошо|Согласен|Принять все)$/i }).first()
  if (await cookieButton.isVisible()) await cookieButton.click()
  await page.waitForTimeout(200)
  await sharp(await page.screenshot()).webp({ quality: 85 }).toFile('public/projects/kep-mobile.webp')
  await writeFile('docs/hero-project-sources.json', JSON.stringify({ desktop: 'https://galochka2.turbohub.website/', mobile: url, mobileViewport: { width: 390, height: 844 }, capturedAt: new Date().toISOString() }, null, 2))
  console.log('Prepared responsive Galochka images and a real KEP mobile screenshot.')
} finally { await browser.close() }
