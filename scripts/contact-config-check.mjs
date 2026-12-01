import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
// Development-only fixtures: restore the exact original configuration even on failure.
const path = new URL('../app/data/site.ts', import.meta.url)
const original = await readFile(path, 'utf8')
const browser = await chromium.launch()
const page = await browser.newPage()
await page.addInitScript(() => localStorage.setItem('as-analytics-consent-v1', JSON.stringify({status:'rejected',version:1,chosenAt:new Date().toISOString()})))
const maxUrl = 'https://max.ru/u/test_profile'
const botUrl = 'https://t.me/example_test_bot'
try {
 for (const [index, max, bot] of [[1,null,null],[2,maxUrl,null],[3,maxUrl,botUrl],[4,null,botUrl],[5,'https://evil.example/u/test','javascript:alert(1)']]) {
  const fixture = original.replace(/telegramBot: \{[^\n]+/, `telegramBot: { enabled: ${!!bot}, url: ${JSON.stringify(bot)} as string | null },`).replace(/max: \{[^\n]+/, `max: { enabled: ${!!max}, personalUrl: ${JSON.stringify(max)} as string | null },`)
  await writeFile(path, fixture)
  await page.waitForTimeout(1800)
  for (const width of [320,390,1440]) {
   await page.setViewportSize({width,height:1000})
   await page.goto('http://127.0.0.1:3000/', {waitUntil:'networkidle'})
   const inline = page.locator('#brief .contact-options')
   assert.equal(await inline.count(),1)
   assert.equal(await inline.locator('a[href^="https://max.ru/"]').count(),max === maxUrl ? 1 : 0)
   assert.equal(await inline.locator('a.contact-bot').count(),bot === botUrl ? 1 : 0)
   assert.equal(await page.locator('#brief .lead-form .contact-options').count(),0)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(index === 3 && width !== 320) await page.locator('#brief').screenshot({path:`test-results/contact-section-configured-${width}.png`})
   await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).click()
   for(const choice of ['Нужны обращения от клиентов','Одну услугу','Реклама','Оставить заявку','Только идея']) {
    await page.locator('.quiz-options').getByText(choice,{exact:true}).click()
    await page.locator('.quiz-next').click()
   }
   await page.locator('.quiz-next-step button').click()
   const standalone = page.locator('.quiz-dialog .contact-options--standalone')
   assert.equal(await standalone.count(),1)
   assert.equal(await standalone.locator('a[href^="https://max.ru/"]').count(),max === maxUrl ? 1 : 0)
   assert.equal(await standalone.locator('a.contact-bot').count(),bot === botUrl ? 1 : 0)
   assert.ok(await standalone.evaluate(el=>el.scrollWidth<=el.clientWidth))
  }
  console.log(`Contact configuration ${index}: inline and quiz passed at 320, 390, 1440px`)
 }
} finally {
 await writeFile(path, original)
 await browser.close()
}
