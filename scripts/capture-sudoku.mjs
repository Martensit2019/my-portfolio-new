import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'

const source = 'https://sudoku-three-eta.vercel.app/'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const response = await page.goto(source, { waitUntil: 'networkidle' })
  if (response.status() !== 200) throw new Error('Sudoku demo is unavailable')
  const capture = async name => {
    await page.evaluate(() => document.fonts.ready)
    await sharp(await page.screenshot()).webp({ quality: 90 }).toFile(`public/projects/${name}.webp`)
  }
  await page.getByRole('button', { name: 'Новая игра' }).click()
  await capture('sudoku-difficulty')
  await page.getByRole('button', { name: 'Легкий', exact: true }).click()
  await page.locator('.board .cell').first().waitFor()
  await capture('sudoku')
  await page.locator('.cell:not(.filled)').first().click()
  await page.locator('.control-actions__btn').filter({ hasText: 'Заметки' }).click()
  await page.locator('.control-values-btn').nth(0).click()
  await page.locator('.control-values-btn').nth(2).click()
  await capture('sudoku-notes')
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('sudoku-mobile')
  await mkdir('docs', { recursive: true })
  await writeFile('docs/sudoku-image-sources.json', JSON.stringify({
    source, capturedAt: new Date().toISOString(),
    method: 'Unmodified live application; normal UI clicks, viewport screenshots, WebP compression.',
    images: ['sudoku', 'sudoku-difficulty', 'sudoku-notes', 'sudoku-mobile'].map(name => `/projects/${name}.webp`),
  }, null, 2) + '\n')
} finally {
  await browser.close()
}
