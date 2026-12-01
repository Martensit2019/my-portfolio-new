import { chromium } from 'playwright'
import sharp from 'sharp'
const browser = await chromium.launch()
try {
 const page = await browser.newPage({ viewport: { width:1440, height:1000 } })
 await page.goto('http://127.0.0.1:3001/', { waitUntil:'networkidle' })
 await page.locator('#projects').scrollIntoViewIfNeeded()
 await page.evaluate(async () => { document.activeElement?.blur(); await Promise.all([...document.querySelectorAll('#projects img')].map(img => img.decode().catch(() => {}))) })
 const screenshot = await page.locator('#projects').screenshot({ style: '.skip-link { visibility: hidden !important; }' })
 await sharp(screenshot).extract({left:0,top:0,width:1440,height:1490}).toFile('test-results/new-projects-preview.png')
 console.log('Saved preview of the four added sites.')
} finally { await browser.close() }
