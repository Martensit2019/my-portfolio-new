import { mockLeadConsent } from './backend/browser-fixtures.mjs'
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base=process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const browser=await chromium.launch();
const errors=[];
const leadAnswers=['Нужны обращения от клиентов','Одну услугу','Реклама','Оставить заявку','Только идея'];
await fs.mkdir('test-results',{recursive:true});
try {
 for(const width of [1440,1280,1024,768,390,375,320]) {
  const context=await browser.newContext({viewport:{width,height:900}});
  const page=await context.newPage();;
await mockLeadConsent(page);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator('#quiz').scrollIntoViewIfNeeded();
  await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).click();
  await page.locator('.quiz-dialog[open]').waitFor();
  const before=await page.evaluate(()=>scrollY);
  assert.equal(await page.locator('.quiz-next').isDisabled(),true);
  for(const [index, choice] of leadAnswers.entries()) {
   assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),String((index+1)*20));
   assert.equal(await page.locator('.quiz-progress-percent').innerText(),`${(index+1)*20}%`);
   await page.locator('.quiz-options').getByText(choice,{exact:true}).click();
   await page.locator('.quiz-next').click();
  }
  assert.match(await page.locator('#quiz-heading').innerText(),/Лендинг/);
  // The header must keep its initial position through the entire dialog scroll range.
  await page.locator('.quiz-dialog-inner').evaluate(el=>el.scrollTop=0);
  const headerTop=await page.locator('.quiz-dialog-top').evaluate(el=>el.getBoundingClientRect().top);
  const bounds = await page.locator('.quiz-dialog').evaluate(el=>{
   const outer=el.getBoundingClientRect(), inner=el.querySelector('.quiz-dialog-inner').getBoundingClientRect();
   return {top:inner.top-outer.top,bottom:outer.bottom-inner.bottom,right:outer.right-inner.right};
  });
  if(width>=768) assert.ok(bounds.top>20 && bounds.bottom>=18 && bounds.right>=6,'scroll area overlaps rounded corners');

  for(const scroll of [32,160,100000]) {
   await page.locator('.quiz-dialog-inner').evaluate((el,top)=>{el.scrollTop=top;},scroll);
   assert.ok(Math.abs(await page.locator('.quiz-dialog-top').evaluate(el=>el.getBoundingClientRect().top)-headerTop)<1,'quiz header moved while scrolling');
  }
  if([390,1440].includes(width)) await page.locator('.quiz-dialog').screenshot({path:`test-results/quiz-scroll-${width}.png`});
  await page.locator('.quiz-dialog-inner').evaluate(el=>el.scrollTop=0);

  assert.equal(await page.locator('.quiz-contact').count(),0);
  for (const name of ['Что входит в первый этап','План действий','Что подготовить','Что можно отложить','Следующий шаг']) assert.equal(await page.getByRole('heading',{name,exact:true}).count(),1);
  await page.locator('.quiz-answers summary').click();
  for (const answer of leadAnswers.slice(1)) assert.ok((await page.locator('.quiz-answers').innerText()).includes(answer));
  // Exercise successful copying without relying on OS clipboard permissions.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.quizCopiedPlan=value;}}}));
  await page.getByRole('button',{name:'Скопировать план',exact:true}).click();
  await page.getByRole('button',{name:'План скопирован',exact:true}).waitFor();
  const copied=await page.evaluate(()=>window.quizCopiedPlan);
  for(const answer of leadAnswers) assert.ok(copied.includes(answer));
  assert.ok(copied.includes('Можно отложить:'));
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('Clipboard denied');}}}));
  await page.getByRole('button',{name:'План скопирован',exact:true}).click();
  await page.locator('#quiz-plan').waitFor();
  assert.equal(await page.locator('#quiz-plan').inputValue(),copied);
  assert.equal(await page.locator('#quiz-plan').evaluate(el=>el.selectionEnd-el.selectionStart),copied.length);
  // Tab is trapped on both ends; Escape returns focus to the launcher.
  await page.getByRole('button',{name:'Закрыть квиз',exact:true}).focus();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.getByRole('button',{name:'Обсудить структуру сайта',exact:true}).evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Tab');
  assert.equal(await page.getByRole('button',{name:'Закрыть квиз',exact:true}).evaluate(el=>document.activeElement===el),true);
  await page.getByRole('button',{name:'Изменить ответы',exact:true}).click();
  assert.equal(await page.locator('input:checked').inputValue(),'Только идея');
  await page.locator('.quiz-next').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.quiz-dialog').evaluate(el=>el.open),false);
  await page.waitForFunction(()=>document.documentElement.style.overflow === '');
  assert.equal(await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).evaluate(el=>document.activeElement===el),true);
  assert.ok(Math.abs((await page.evaluate(()=>scrollY))-before)<3);
  await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).click();
  assert.match(await page.locator('#quiz-heading').innerText(),/Лендинг/);
  await page.locator('.quiz-dialog-inner').evaluate(el=>el.scrollTop=0);
  await page.locator('.quiz-dialog').screenshot({path:`test-results/quiz-plan-${width}.png`});
  await page.getByRole('button',{name:'Обсудить структуру сайта',exact:true}).click();
  const form=page.locator('.quiz-contact form');
  await form.locator('.form-submit').click();
  assert.equal(await page.locator('#quiz-contact').evaluate(el=>document.activeElement===el),true);
  await page.locator('#quiz-name').fill('Тест квиза');
  await page.locator('#quiz-method').selectOption('email');
  await page.locator('#quiz-contact').fill('quiz@example.com');
  await page.locator('#quiz-consent').check();
  const payloads=[];
  await page.route('**/api/v1/leads',async route=>{
   payloads.push(route.request().postDataJSON());
   await route.fulfill({status:payloads.length===1?503:200,contentType:'application/json',body:JSON.stringify(payloads.length===1?{message:'Тест: доставка временно недоступна'}:{success:true})});
  });
  await form.locator('.form-submit').click();
  await page.locator('.quiz-contact .form-error').waitFor();
  assert.equal(await page.locator('#quiz-contact').inputValue(),'quiz@example.com');
  const overflow=await page.locator('.quiz-dialog').evaluate(el=>({page:document.documentElement.scrollWidth>innerWidth,dialog:el.scrollWidth>el.clientWidth+1}));
  assert.deepEqual(overflow,{page:false,dialog:false});
  const ids=await page.locator('[id]').evaluateAll(els=>els.map(el=>el.id));
  assert.equal(ids.length,new Set(ids).size,'duplicate IDs');
  const axe=await new AxeBuilder({page}).include('.quiz-dialog').analyze();
  if(axe.violations.length) await fs.writeFile(`test-results/quiz-axe-${width}.json`,JSON.stringify(axe.violations,null,2));
  assert.equal(axe.violations.length,0,`axe violations at ${width}`);
  if(width===390||width===320) {
   await page.locator('.quiz-dialog-inner').evaluate(el=>el.scrollTop=0);
   await page.locator('.quiz-dialog').screenshot({path:`test-results/quiz-result-${width}.png`});
  }
  await form.locator('.form-submit').click();
  await page.locator('.quiz-contact .form-success').waitFor();
  assert.equal(payloads.length,2);
  for(const answer of leadAnswers) assert.ok(payloads[1].quiz.answers.includes(answer));
  assert.equal(payloads[1].projectType,'Сайт под ключ');
  await page.getByRole('button',{name:'Закрыть квиз',exact:true}).click();
  console.log(JSON.stringify({width,flow:'passed',delivery:'mocked error and success',axe:0,overflow:false}));
  await context.close();
 }
 const paths=[
  {answers:['Нужно представить компанию, услуги или продукт','Партнёры','Как работает продукт','Несколько направлений','Презентация'],expected:'Сайт под ключ',cta:'Обсудить структуру сайта',example:true,title:/отдельными страницами/},
  {answers:['Сайт уже есть, но его нужно улучшить','Неудобно на телефоне','Обращение не отправляется','Готов рассмотреть переработку','Частично'],expected:'Доработка сайта',cta:'Отправить сайт на разбор',title:/мобильную/},
  {answers:['Хочу сократить ручную работу','Переносить данные','Несколько сервисов','Сотрудники','Ежедневно'],expected:'Автоматизация',cta:'Обсудить автоматизацию',title:/Интеграция/},
  {answers:['Хочу сократить ручную работу','Собирать заявки','Telegram','Клиенты и сотрудники','Много раз в день'],expected:'Telegram-бот с админкой',cta:'Обсудить автоматизацию',title:/Telegram-бот/},
  {answers:['Нужен разработчик для готовой задачи','Подключить API','Документация API','Подключение к команде','Есть конкретная дата'],expected:'Frontend / Vue 3',cta:'Передать задачу на оценку',title:/API/},
 ];
 for (const {answers,expected,cta,example,title} of paths) {
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();;
await mockLeadConsent(page);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base,{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).click();
  // Switch from a completed path: old answers must not preselect the new path.
  for (const choice of leadAnswers) {
   await page.locator('.quiz-options').getByText(choice,{exact:true}).click();await page.locator('.quiz-next').click();
  }
  await page.getByRole('button',{name:'Изменить ответы',exact:true}).click();
  for(let index=0;index<4;index++) await page.getByRole('button',{name:'Назад',exact:true}).click();
  await page.locator('.quiz-options').getByText(answers[0],{exact:true}).click();await page.locator('.quiz-next').click();
  assert.equal(await page.locator('input:checked').count(),0);
  assert.equal(await page.locator('.quiz-next').isDisabled(),true);
  for (const choice of answers.slice(1)) {
   await page.locator('.quiz-options').getByText(choice,{exact:true}).click();await page.locator('.quiz-next').click();
  }
  assert.match(await page.locator('#quiz-heading').innerText(),title);
  assert.equal(await page.locator('.quiz-example').count(),example?1:0,'only relevant confirmed examples');
  const axe=await new AxeBuilder({page}).include('.quiz-dialog').analyze();assert.equal(axe.violations.length,0);
  await page.getByRole('button',{name:cta,exact:true}).click();
  await page.locator('#quiz-contact').fill('@test_user');await page.locator('#quiz-consent').check();
  let submitted;
  await page.route('**/api/v1/leads',async route=>{submitted=route.request().postDataJSON();await route.fulfill({contentType:'application/json',body:'{"success":true}'});});
  await page.locator('.quiz-contact .form-submit').click();await page.locator('.quiz-contact .form-success').waitFor();
  assert.equal(submitted.projectType,expected);
  for(const answer of answers) assert.ok(submitted.quiz.answers.includes(answer));
  assert.ok(!submitted.quiz.answers.includes(leadAnswers[0]));
  console.log(expected+': branch switch, recommendation and mocked delivery passed');await context.close();
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();}
