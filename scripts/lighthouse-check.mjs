import lighthouse from 'lighthouse'
import { launch } from 'chrome-launcher'
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless', '--no-sandbox'] })
try {
  const result = await lighthouse(process.env.TEST_BASE_URL || 'http://127.0.0.1:3001', { port: chrome.port, logLevel: 'error', output: ['html', 'json'], onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] })
  await writeFile('test-results/lighthouse.html', result.report[0])
  await writeFile('test-results/lighthouse.json', result.report[1])
  console.log(JSON.stringify({ scores: Object.fromEntries(Object.entries(result.lhr.categories).map(([key, value]) => [key, Math.round(value.score * 100)])), metrics: { lcp: result.lhr.audits['largest-contentful-paint'].displayValue, cls: result.lhr.audits['cumulative-layout-shift'].displayValue, tbt: result.lhr.audits['total-blocking-time'].displayValue } }, null, 2))
} finally { await chrome.kill() }
