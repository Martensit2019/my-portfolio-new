import { chromium } from 'playwright'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'

const projects = [
  { slug: 'turbohub', url: 'https://th2.turbohub.website/' },
  { slug: 'kep', url: 'https://kapp2.turbohub.website/' },
  { slug: 'galochka', url: 'https://galochka2.turbohub.website/' },
  { slug: 'rpabot', url: 'https://rpabot2.turbohub.website/' },
]
const browser = await chromium.launch()
const sources = []
try {
  for (const project of projects) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    // Capture the presentation only; never submit production forms.
    await page.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort())
    const response = await page.goto(project.url, { waitUntil: 'domcontentloaded', timeout: 40000 })
    if (response?.status() !== 200) throw new Error(`Unavailable project: ${project.url}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1300)
    const cookieButton = page.getByRole('button', { name: /^(Принять|Понятно|Хорошо|Согласен|Принять все)$/i }).first()
    if (await cookieButton.isVisible()) await cookieButton.click()
    await page.waitForTimeout(200)
    await sharp(await page.screenshot()).webp({ quality: 85 }).toFile(`public/projects/${project.slug}.webp`)
    const heading = await page.locator('h1').innerText()
    sources.push({ ...project, heading, capturedAt: new Date().toISOString() })
    console.log(`${project.slug}: ${heading.replaceAll('\n', ' ')}`)
    await context.close()
  }
  await writeFile('docs/sunbay-project-sources.json', JSON.stringify(sources, null, 2))
} finally { await browser.close() }
