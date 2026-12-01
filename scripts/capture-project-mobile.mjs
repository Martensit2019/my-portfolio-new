import { chromium } from 'playwright'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
import { projects } from '../app/data/projects.ts'
const selected = process.argv.slice(2)
const sources = selected.length ? selected.map(slug => {
  const project = projects.find(project => project.slug === slug)
  if (!project) throw new Error(`Unknown project: ${slug}`)
  return project
}) : projects
const manifest = []
const browser = await chromium.launch()
try {
  for (const project of sources) {
    const url = new URL(project.legacy, 'https://andreyspichak.ru').href
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort())
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 40000 })
    if (response?.status() !== 200) throw new Error(`Unavailable source: ${url}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1200)
    const accept = page.getByRole('button', { name: /^(Принять|Понятно|Хорошо|Согласен|Принять все)$/i }).first()
    if (await accept.isVisible()) await accept.click()
    await page.waitForTimeout(200)
    await sharp(await page.screenshot()).webp({ quality: 85 }).toFile(`public${project.mobileImage}`)
    manifest.push({ slug: project.slug, source: url, viewport: { width: 390, height: 844 }, image: project.mobileImage, capturedAt: new Date().toISOString() })
    console.log(`Captured real mobile version: ${project.slug}`)
    await context.close()
  }
  await writeFile('docs/mobile-project-sources.json', JSON.stringify(manifest, null, 2))
} finally { await browser.close() }
