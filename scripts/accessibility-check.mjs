import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch()
const context = await browser.newContext()
const page = await context.newPage()
const all = []
for (const width of [1440, 390, 320]) {
  await page.setViewportSize({ width, height: 900 })
  for (const route of ['/', '/portfolio', '/portfolio/emilia', '/services/websites', '/services/automation', '/for-agencies', '/contacts', '/privacy', '/consent']) {
    await page.goto((process.env.TEST_BASE_URL || 'http://127.0.0.1:3000') + route, { waitUntil: 'networkidle' })
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    all.push({ width, route, violations: result.violations.map(v => ({ id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })) })
  }
}
await browser.close()
await writeFile('test-results/accessibility-report.json', JSON.stringify(all, null, 2))
const failures = all.filter(row => row.violations.length)
console.log(JSON.stringify({ checks: all.length, failures: failures.map(row => ({ route: row.route, width: row.width, rules: row.violations.map(v => v.id) })) }, null, 2))
if (failures.length) process.exitCode = 1
