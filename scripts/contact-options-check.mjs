import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch()
const page = await browser.newPage()
await page.addInitScript(() => localStorage.setItem('as-analytics-consent-v1', JSON.stringify({status:'rejected',version:1,chosenAt:new Date().toISOString()})))
const errors = []
page.on('pageerror', e => errors.push(e.message))
await mkdir('test-results', { recursive: true })
for (const width of [320,375,390,430,768,1024,1280,1440,1920]) {
 await page.setViewportSize({width,height:1000})
 for (const path of ['/', '/contacts', '/for-agencies', '/services/websites', '/services/automation', '/portfolio/sudoku', '/portfolio/galochka']) {
 await page.goto('http://127.0.0.1:3000' + path, {waitUntil:'networkidle'})
 assert.equal(await page.locator('#brief .contact-options').count(),1)
 assert.equal(await page.locator('#brief .lead-form .contact-options').count(),0)
 assert.equal(await page.locator('#brief .contact-options--inline.contact-options--dark').count(),1)
 if(path === '/contacts') assert.equal(await page.locator('.contacts-hero a[href*="t.me"], .contacts-hero a[href^="mailto:"]').count(),2)
 const block=page.locator('.contact-options')
 assert.equal(await block.locator('a').count(),2)
 assert.equal(await block.locator('a').first().getAttribute('href'),'https://t.me/m/5F7XEv2mZmEy')
 assert.equal(await block.locator('a').last().getAttribute('href'),'mailto:777@andreyspichak.ru')
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.locator('#lead-name').fill('Проверка')
 await page.locator('#lead-method').selectOption('max')
 await page.locator('#lead-contact').fill('https://max.ru/u/test_profile')
 await block.locator('a').first().focus()
 assert.ok(await block.locator('a').first().evaluate(el=>el===document.activeElement))
 await page.keyboard.press('Tab')
 assert.ok(await block.locator('a').last().evaluate(el=>el===document.activeElement))
 // Prevent only external navigation in this test; the real element remains a normal link.
 await block.locator('a').first().evaluate(el=>el.addEventListener('click',event=>event.preventDefault(),{once:true}))
 await block.locator('a').first().click()
 assert.equal(await page.locator('#lead-name').inputValue(),'Проверка')
 if (path === '/contacts' && [390,768,1440].includes(width)) await page.locator('#brief').screenshot({path:`test-results/contact-section-${width}.png`})
 }
}
assert.deepEqual(errors,[])
console.log('Contact layout, links, MAX field, keyboard and retained input passed at nine widths')
await browser.close()
