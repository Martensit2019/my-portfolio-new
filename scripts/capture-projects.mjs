import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
const origin = 'https://andreyspichak.ru'
const projects = [{ slug: 'emilia', path: '/emilia/' }, { slug: 'togreece', path: '/togreece/' }, { slug: 'alpek', path: '/alpek/index.html' }, { slug: 'muztorgpro', path: '/muztorgpro/' }, { slug: 'pod', path: '/pod/' }, { slug: 'dogs', path: '/dogs/' }]
await mkdir('test-results/originals', { recursive: true })
const browser = await chromium.launch({ headless: true })
const report = []
for (const project of projects) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 })
  await page.goto(origin + project.path, { waitUntil: 'domcontentloaded', timeout: 40000 })
  await page.waitForTimeout(2000)
  const screenshot = await page.screenshot()
  await sharp(screenshot).webp({ quality: 84 }).toFile(`public/projects/${project.slug}.webp`)
  if (project.slug === 'emilia') for (const width of [480, 960]) await sharp(screenshot).resize(width).webp({ quality: 80 }).toFile(`public/projects/emilia-${width}.webp`)
  report.push({ ...project, source: origin + project.path, capturedAt: new Date().toISOString() })
  console.log(`Captured ${project.slug}`)
  if (project.slug === 'togreece') {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(300)
    await sharp(await page.screenshot()).webp({ quality: 85 }).toFile('public/projects/togreece-mobile.webp')
  }
  await page.close()
}
await sharp('public/andrey-original.jpg').resize(640, 800, { fit: 'cover' }).webp({ quality: 85 }).toFile('public/andrey.webp')
// Most social platforms require raster Open Graph images.
await sharp('public/og-image.svg').png().toFile('public/og-image.png')
await writeFile('docs/project-sources.json', JSON.stringify(report, null, 2))
await browser.close()
console.log('Captured six original projects and a mobile screen; optimized portrait and Open Graph.')
