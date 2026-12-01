import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch()
try {
 const context=await browser.newContext({viewport:{width:1440,height:1000}})
 const page=await context.newPage();
await mockLeadConsent(page);
 await page.addInitScript(()=>localStorage.setItem('as-analytics-consent-v1',JSON.stringify({status:'rejected',version:1,chosenAt:new Date().toISOString()})))
 await page.goto('http://127.0.0.1:3000/contacts',{waitUntil:'networkidle'})
 assert.equal(await page.locator('#brief .lead-form-intro h3').innerText(),'Расскажите о проекте')
 assert.equal(await page.locator('#brief .contact-next li').count(),3)
 assert.equal(await page.locator('#brief .form-submit').innerText(),'Обсудить проект')
 assert.ok((await page.locator('#brief h2').innerText()).includes('Есть задача или идея?'))
 const telegram=page.locator('#brief .contact-options-personal a').first()
 const buttonBox=await telegram.boundingBox(), groupBox=await page.locator('#brief .contact-options-personal').boundingBox()
 assert.ok(buttonBox.width < groupBox.width*.7,'single Telegram stretched')
 assert.deepEqual((await new AxeBuilder({page}).include('#brief').analyze()).violations,[])
 await page.locator('#brief .form-submit').click()
 assert.equal(await page.locator('#lead-contact').getAttribute('aria-invalid'),'true')
 assert.equal(await page.locator('#lead-consent').isChecked(),false)
 assert.equal(await page.locator('#lead-consent').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(197, 62, 75)')
 for(const [method,contact,type] of [['email','test@example.com','email'],['phone','+79991234567','tel'],['telegram','@test_user','text'],['max','https://max.ru/u/test_profile','text']]) {
  await page.locator('#lead-method').selectOption(method)
  await page.locator('#lead-contact').fill(contact)
  assert.equal(await page.locator('#lead-contact').getAttribute('type'),type)
 }
 await page.locator('#lead-contact').fill('https://evil.example/u/test')
 await page.locator('#lead-consent').check()
 await page.locator('#brief .form-submit').click()
 assert.ok(await page.locator('#lead-error-contact').isVisible())
 await page.locator('#lead-contact').fill('https://max.ru/u/test_profile')
 let submitted
 await page.route('**/api/v1/leads',async route=>{ submitted=route.request().postDataJSON(); await new Promise(resolve=>setTimeout(resolve,500)); await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Тестовая ошибка доставки'})}) })
 await page.locator('#brief .form-submit').click()
 assert.ok(await page.locator('#brief .form-submit').isDisabled())
 await page.locator('#brief .form-error').waitFor()
 assert.equal(await page.locator('#lead-contact').inputValue(),'https://max.ru/u/test_profile')
 await page.unroute('**/api/v1/leads')
 await page.route('**/api/v1/leads',route=>route.fulfill({contentType:'application/json',body:'{"success":true}'}))
 await page.locator('#brief .form-submit').click()
 await page.locator('#brief .form-success').waitFor()
 assert.equal(submitted.method,'max')
 assert.equal(submitted.consent.accepted, true)
 console.log('Contact form: hierarchy, compact link, axe, methods, validation, consent, loading, error retention and mocked success passed')
} finally {await browser.close()}
