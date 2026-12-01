import { chromium, firefox, webkit } from 'playwright'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { mockLeadConsent } from './backend/browser-fixtures.mjs'
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3128',results=[]
for(const [name,engine]of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch()
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(/hydration|E2005/i.test(m.text()))errors.push(m.text())})
  await mockLeadConsent(page)
  for(const path of ['/','/services/websites','/portfolio','/portfolio/emilia','/contacts','/privacy','/admin/login']){
   const r=await page.goto(base+path,{waitUntil:'networkidle'})
   assert.equal(r.status(),200)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,path)
  }
  await page.goto(base+'/contacts',{waitUntil:'networkidle'})
  await page.getByRole('button',{name:'Открыть меню',exact:true}).click()
  for(let i=0;i<8;i++){await page.keyboard.press('Tab');assert(await page.evaluate(()=>!!document.activeElement.closest('dialog')))}
  await page.keyboard.press('Escape')
  await page.locator('#lead-contact').fill('engine-audit@example.test')
  await page.locator('#lead-consent').check()
  await page.goto(base+'/',{waitUntil:'networkidle'})
  await page.locator('#quiz').scrollIntoViewIfNeeded()
  await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).click()
  await page.locator('.quiz-dialog[open]').waitFor()
  await page.locator('.quiz-option').first().click()
  await page.locator('.quiz-next').click()
  await page.locator('.quiz-back').click()
  await page.keyboard.press('Escape')
  await page.locator('.quiz-dialog[open]').waitFor({state:'hidden'})
  await page.setViewportSize({width:320,height:900})
  await page.goto(base+'/portfolio',{waitUntil:'networkidle'})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  // The accessible name includes the visible project count (e.g. "Лендинги6").
  await page.getByRole('button',{name:/^Лендинги/}).click()
  assert.equal(await page.locator('.project-card').count(),6)
  await page.setViewportSize({width:844,height:390})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.deepEqual(errors,[])
  results.push({engine:name,version:browser.version(),pages:7,menuKeyboard:true,quizBackEscape:true,formInputs:true,filters:true,reducedMotion:true,landscape:true,errors})
 }finally{await browser.close();await writeFile('.data/final-technical-audit/after/cross-browser.json',JSON.stringify(results,null,2))}
}
console.log('Chromium, Firefox and WebKit checks passed.')
