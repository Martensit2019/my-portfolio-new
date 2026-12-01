import assert from 'node:assert/strict'
import{spawn,type ChildProcess}from'node:child_process'
import{randomUUID,randomBytes,createHmac}from'node:crypto'
import{mkdir,writeFile}from'node:fs/promises'
import{setTimeout as delay}from'node:timers/promises'
import{chromium,type Page}from'playwright'
import AxeBuilder from '@axe-core/playwright'
import{eq,inArray}from'drizzle-orm'
import{createDatabase}from'../server/db'
import{users,leads,leadNotes,leadEvents,consents,privacyRequests,auditLogs,notificationOutbox,notificationSettings,rateLimits}from'../server/db/schema'
import{hashAdminPassword}from'../server/services/passwords'
import{activeConsent}from'../server/services/consents'
import{assertTestDatabase}from'./backend/cli'
import{leadStatuses,leadPriorities,leadSources}from'../shared/types/admin'
import{leadTypes}from'../shared/lead-intent'
import{getQuizQuestions,quizEntry}from'../shared/quiz'
import{QUIZ_VERSION}from'../shared/schemas/leads'

assertTestDatabase(process.env.TEST_DATABASE_URL!)
const conn=createDatabase(process.env.TEST_DATABASE_URL!),base='http://127.0.0.1:3113',directory=process.env.ADMIN_QA_OUTPUT||'.data/admin-ui-qa'
const login='ui-'+randomUUID(),password=randomBytes(24).toString('hex'),secret=randomBytes(32).toString('hex')
const ids:string[]=[],tasks:string[]=[],screens:string[]=[],checks:string[]=[],axeResults:unknown[]=[],errors:string[]=[],external:string[]=[]
let admin='',server:ChildProcess|undefined,page:Page|undefined
const previousSettings=(await conn.db.select().from(notificationSettings))[0]
await mkdir(directory,{recursive:true})
async function ledger(cleaned=false){await writeFile(directory+'/ledger.json',JSON.stringify({database:'portfolio_test',admin,leadIds:ids,taskIds:tasks,previousSettings:previousSettings||null,rateLimitKeys:['login-ip:127.0.0.1','login-account:'+login].map(value=>createHmac('sha256',secret).update(value).digest('hex')),cleaned},null,2))}
const browser=await chromium.launch()
async function shot(name:string){await page!.screenshot({path:`${directory}/${name}.png`,fullPage:true});screens.push(name);console.log('Screenshot: '+name)}
async function axe(name:string){const result=await new AxeBuilder({page:page!}).include('.admin-scope').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();axeResults.push({name,violations:result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});assert.deepEqual(result.violations.map(v=>v.id),[],`axe ${name}`)}
async function noOverflow(){const geometry=await page!.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,elements:[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,class:e.className.toString(),right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width})).filter(e=>e.right>innerWidth+1).sort((a,b)=>b.right-a.right).slice(0,15)}));if(geometry.scroll>geometry.width){await writeFile(directory+'/overflow.json',JSON.stringify({path:new URL(page!.url()).pathname,...geometry},null,2))}assert.equal(geometry.scroll>geometry.width,false,'Глобальная горизонтальная прокрутка')}
async function ready(path:string,heading:string){await page!.goto(base+path,{waitUntil:'networkidle'});await page!.getByRole('heading',{name:heading,exact:true}).waitFor();await page!.locator('[aria-label="Загрузка данных"]').waitFor({state:'hidden'});await noOverflow()}
try{
 const user=(await conn.db.insert(users).values({login,passwordHash:await hashAdminPassword(password)}).returning({id:users.id}))[0]!;admin=user.id;await ledger()
 const version=await activeConsent(conn.db)
 for(let i=0;i<38;i++){
   let quiz: {version:string;answers:string[]}|undefined
   if(i<5){const answers=[quizEntry.options[i]!];while(answers.length<5)answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!);quiz={version:QUIZ_VERSION,answers}}
   const row=(await conn.db.insert(leads).values({name:i===8?'Синтетическое очень длинное имя для проверки переноса текста и компактной таблицы':'QA Клиент '+String(i).padStart(2,'0'),contact:`qa-${i}-${login}@example.test`,preferredContactMethod:'email',source:i<5?'quiz':leadSources[i%leadSources.length]!,formId:i<5?'quiz-main':'admin-ui-qa',pagePath:'/contacts',serviceType:leadTypes[i%leadTypes.length]!,projectType:leadTypes[i%leadTypes.length]!,message:i===8?'Длинный синтетический текст. '.repeat(60):'Синтетическая задача для проверки интерфейса.',status:leadStatuses[i%leadStatuses.length]!,priority:leadPriorities[i%leadPriorities.length]!,quizAnswers:quiz,quizVersion:quiz?QUIZ_VERSION:null,legalBasis:'consent',retentionUntil:new Date(Date.now()+(i===35?-1:i===36?3:30)*86400000),processingState:i===34?'restricted':'active',createdAt:new Date(Date.now()-i*3600000)}).returning({id:leads.id}))[0]!;ids.push(row.id);await ledger()
   await conn.db.insert(leadEvents).values({leadId:row.id,actorId:admin,eventType:'created'})
   await conn.db.insert(consents).values({leadId:row.id,consentVersionId:version.id,formId:'admin-ui-qa'})
 }
 await conn.db.insert(leadNotes).values({leadId:ids[0]!,authorId:admin,content:'Синтетическая заметка: обсудить следующий шаг.'})
 await conn.db.insert(privacyRequests).values([{leadId:ids[34],actorId:admin,requestType:'erasure',identityVerification:'Синтетическая проверка владельца данных.',basisReview:'Синтетическая проверка отсутствия иных оснований.',otherBasis:false},{leadId:ids[33],actorId:admin,requestType:'withdrawal',identityVerification:'Синтетическая проверка владельца данных.',basisReview:'Есть синтетическое договорное основание.',otherBasis:true}])
 for(const status of ['pending','processing','sent','failed','disabled']as const){const t=(await conn.db.insert(notificationOutbox).values({status,attempts:status==='failed'?5:1,lastErrorCode:status==='failed'?'TELEGRAM_UNAVAILABLE':null}).returning({id:notificationOutbox.id}))[0]!;tasks.push(t.id);await ledger()}
 server=spawn(process.execPath,process.argv.includes('--production')?['.output/server/index.mjs']:['node_modules/nuxt/bin/nuxt.mjs','dev','--no-fork','--host','127.0.0.1','--port','3113'],{windowsHide:true,stdio:'ignore',env:{...process.env,HOST:'127.0.0.1',PORT:'3113',NITRO_HOST:'127.0.0.1',NITRO_PORT:'3113',PORTFOLIO_BUILD_DIR:'.data/qa-build/admin',NUXT_IGNORE_LOCK:'1',APP_ENV:'test',DATABASE_URL:process.env.TEST_DATABASE_URL!,APP_BASE_URL:base,ADMIN_BASE_URL:'',DATA_HMAC_SECRET:secret,NUXT_SESSION_PASSWORD:randomBytes(32).toString('hex'),TELEGRAM_NOTIFICATION_MODE:'mock',TELEGRAM_BOT_TOKEN:'',TELEGRAM_ADMIN_CHAT_ID:'',LEAD_COLLECTION_ENABLED:'true',ALLOW_LOCAL_TEST_LEADS:'true'}})
 let available=false
 for(let i=0;i<120;i++){try{if((await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){available=true;break}}catch{ /* Wait for the owned loopback server. */ }await delay(1000)}assert(available,'QA-сервер не запустился')
 const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'})
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['127.0.0.1','localhost'].includes(new URL(r.url()).hostname)&&!r.url().startsWith('data:'))external.push(new URL(r.url()).hostname)})
 await page.goto(base+'/admin/login',{waitUntil:'networkidle'});await shot('login');await axe('login-dark')
 await page.locator('#admin-login').fill(login);await page.locator('#admin-password').fill(password)
 await page.getByRole('button',{name:'Показать пароль',exact:true}).click();assert.equal(await page.locator('#admin-password').getAttribute('type'),'text');await page.getByRole('button',{name:'Скрыть пароль',exact:true}).click()
 await page.getByRole('button',{name:'Войти в кабинет',exact:true}).click();await page.waitForURL(base+'/admin');await page.getByRole('heading',{name:'Динамика заявок'}).waitFor()
 await shot('dashboard-desktop-dark');await axe('dashboard-dark');checks.push('Login/show-password/real dashboard')
 const session=await(await context.request.get(base+'/api/admin/v1/auth/session')).json()as{csrfToken:string}
 const headers={Origin:base,'X-CSRF-Token':session.csrfToken}
 const protectedSearch=await context.request.post(base+'/api/admin/v1/leads/search',{headers,data:{search:login,pageSize:25}})
 assert.equal(protectedSearch.status(),200);assert.equal((await protectedSearch.json()as{total:number}).total,38)
 const aggregate=await(await context.request.get(base+'/api/admin/v1/dashboard?days=7')).json()as{trend:unknown[];stats:{total:number}}
 assert.equal(aggregate.trend.length,7);assert(aggregate.stats.total>=38)
 assert.equal((await context.request.get(base+'/api/admin/v1/dashboard?days=365')).status(),422)
 assert.equal((await context.request.post(base+'/api/admin/v1/leads/search',{data:{}})).status(),403)
 await page.getByLabel('Период графика').selectOption('7');await page.waitForResponse(r=>r.url().endsWith('/dashboard?days=7'));await page.waitForTimeout(150)
 await page.getByRole('button',{name:'Включить светлую тему',exact:true}).click();await page.waitForTimeout(100);await shot('dashboard-desktop-light');await axe('dashboard-light')
 assert.equal(await page.locator('html').getAttribute('data-admin-theme'),'light')
 await page.emulateMedia({colorScheme:'dark'});assert.equal(await page.locator('html').getAttribute('data-admin-theme'),'light');await page.getByRole('button',{name:'Включить тёмную тему',exact:true}).click();await page.waitForFunction(()=>document.documentElement.dataset.adminTheme==='dark');assert.equal(await page.getByText('Как в системе',{exact:true}).count(),0);checks.push('Direct light/dark toggle independent of system preference')
 await page.getByRole('button',{name:'Свернуть меню',exact:true}).click();await shot('sidebar-collapsed');await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator('.admin-sidebar').getAttribute('data-collapsed'),'true');await page.getByRole('button',{name:'Развернуть меню',exact:true}).click()
 await page.setViewportSize({width:390,height:844});await shot('dashboard-mobile');await page.getByRole('button',{name:'Открыть навигацию'}).click();await page.getByRole('dialog',{name:'Навигация',exact:true}).waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(await page.getByRole('button',{name:'Открыть навигацию'}).evaluate(e=>e===document.activeElement),true);checks.push('Mobile menu Escape/focus return')
 await page.setViewportSize({width:1440,height:1000});await ready('/admin/leads','Заявки');await shot('leads-desktop');await axe('leads-dark')
 await page.getByLabel('На странице',{exact:true}).selectOption('10');await page.waitForTimeout(500);assert.equal(await page.locator('.admin-desktop-table tbody tr').count(),10)
 await page.getByRole('button',{name:'Следующая страница'}).click();await page.waitForTimeout(400);assert.match(await page.locator('.admin-pagination').innerText(),/11–20/)
 await page.getByRole('button',{name:'Фильтры',exact:false}).click();await shot('filters');await axe('filters-dialog')
 for(const key of [...Array<string>(18).fill('Tab'),'Shift+Tab','Shift+Tab']){await page.keyboard.press(key);assert(await page.getByRole('dialog').evaluate(e=>e.contains(document.activeElement)),'Focus escaped the modal')}
 checks.push('Keyboard Tab/Shift+Tab stays inside modal')
 await page.getByRole('dialog').getByLabel('От',{exact:true}).fill('2026-12-03');await page.getByRole('dialog').getByLabel('До',{exact:true}).fill('2026-12-01');await page.getByRole('button',{name:'Применить',exact:true}).click();await page.getByRole('alert').filter({hasText:'Дата'}).waitFor()
 await page.getByRole('dialog').getByLabel('От',{exact:true}).fill('');await page.getByRole('dialog').getByLabel('До',{exact:true}).fill('');await page.getByRole('dialog').getByLabel('Приоритет',{exact:true}).selectOption('urgent');await page.getByRole('button',{name:'Применить',exact:true}).click();await page.waitForTimeout(400);assert.match(await page.locator('.admin-pagination').innerText(),/1–/)
 await page.getByRole('button',{name:'Сбросить',exact:true}).click();await page.waitForTimeout(400)
 await page.getByLabel('Поиск заявок').fill('zz-not-present-'+login);await page.getByRole('button',{name:'Найти',exact:true}).click();await page.getByRole('heading',{name:'Заявки не найдены'}).waitFor();await shot('leads-empty')
 await page.getByRole('button',{name:'Сбросить',exact:true}).click();await page.waitForTimeout(400)
 await page.locator('.admin-desktop-table .admin-table-number').first().click();await page.getByRole('dialog').waitFor();await page.getByRole('heading',{name:'Контакт и задача'}).count();await page.getByRole('heading',{name:'Описание задачи'}).waitFor();await shot('quick-view');await axe('quick-view');await page.keyboard.press('Escape')
 checks.push('POST search/date validation/filter/pagination/quick view')
 await page.getByRole('button',{name:'Добавить вручную',exact:true}).click();await shot('manual-add');await axe('manual-add')
 const dialog=page.getByRole('dialog');await dialog.getByLabel('Имя',{exact:true}).fill('Синтетический ручной клиент');await dialog.getByLabel('Контакт',{exact:true}).fill('manual-'+login+'@example.test');await dialog.getByLabel('Ссылка на основание и источник данных').fill('Синтетическая проверка договора по обращению клиента.')
 await dialog.getByLabel('Контакт',{exact:true}).fill('invalid-contact');await dialog.getByRole('button',{name:'Сохранить заявку'}).click();assert.equal(await dialog.getByLabel('Контакт',{exact:true}).getAttribute('aria-invalid'),'true');assert.equal(await dialog.getByLabel('Имя',{exact:true}).inputValue(),'Синтетический ручной клиент');await dialog.getByLabel('Контакт',{exact:true}).fill('manual-'+login+'@example.test')
 const manualResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/v1/leads'&&r.request().method()==='POST');await dialog.getByRole('button',{name:'Сохранить заявку'}).click();const manual=await(await manualResponse).json()as{id:string};assert(manual.id);ids.push(manual.id);await ledger();await page.getByRole('dialog').waitFor({state:'hidden'});checks.push('Manual lead through actual API')
 await page.goto(base+'/admin/leads/'+ids[0],{waitUntil:'networkidle'});await page.locator('.admin-detail-grid').waitFor()
 await shot('detail-full');await axe('detail-dark');await page.getByLabel('Статус',{exact:true}).selectOption('contacted');await page.getByLabel('Приоритет',{exact:true}).selectOption('high');await page.getByRole('button',{name:'Сохранить',exact:true}).click();await page.locator('p.admin-success').waitFor()
 await page.getByLabel('Новая заметка').fill('Синтетическая добавленная заметка QA');await page.getByRole('button',{name:'Добавить заметку',exact:true}).click();await page.getByText('Синтетическая добавленная заметка QA',{exact:true}).waitFor();const noteCard=page.locator('.admin-note').filter({hasText:'Синтетическая добавленная заметка QA'});await noteCard.getByRole('button',{name:'Изменить',exact:true}).click();await page.getByLabel('Текст заметки').fill('Синтетическая изменённая заметка QA');await page.getByRole('button',{name:'Сохранить заметку'}).click();await page.getByText('Синтетическая изменённая заметка QA',{exact:true}).waitFor();await page.locator('.admin-note').filter({hasText:'Синтетическая изменённая заметка QA'}).getByRole('button',{name:'Удалить',exact:true}).click();await page.getByRole('alertdialog').waitFor();await shot('danger-confirm');await axe('danger-confirm');await page.getByRole('alertdialog').getByRole('button',{name:'Удалить',exact:true}).click();await page.getByText('Синтетическая изменённая заметка QA',{exact:true}).waitFor({state:'hidden'})
 for(let i=0;i<5;i++){await page.goto(base+'/admin/leads/'+ids[i],{waitUntil:'networkidle'});await page.getByRole('heading',{name:'Ответы квиза',exact:true}).waitFor();assert.equal(await page.locator('.admin-quiz-item').count(),5)}await shot('detail-quiz');checks.push('Status/priority/revision, notes CRUD, five quiz branches')
 await page.getByRole('button',{name:'Запросы субъекта →',exact:true}).click();await page.getByRole('dialog',{name:'Регистрация запроса'}).waitFor();assert.equal(await page.getByRole('dialog').getByText(/UUID/).count(),0);await shot('privacy-register');await axe('privacy-register')
 await page.getByRole('dialog').getByLabel('Как проверены личность и полномочия').fill('Синтетическая проверка из тестового набора.');await page.getByRole('dialog').getByLabel('Результат проверки оснований хранения').fill('Синтетическая проверка: иных оснований нет.');await page.getByRole('button',{name:'Проверить',exact:true}).click();await page.getByRole('button',{name:'Зарегистрировать',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Зарегистрировать',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await shot('privacy');await axe('privacy')
 const protectedRow=page.locator('.admin-history-row').filter({has:page.getByRole('heading',{name:'Отзыв согласия',exact:true})});assert(await protectedRow.getByRole('button',{name:'Уничтожить данные',exact:true}).isDisabled())
 const erasure=page.locator('.admin-history-row').filter({has:page.getByRole('heading',{name:'Уничтожение',exact:true})})
 await erasure.getByRole('button',{name:'Уничтожить данные',exact:true}).click();await page.getByRole('alertdialog').waitFor();await shot('privacy-danger-confirm');await page.getByRole('alertdialog').getByRole('button',{name:'Отмена',exact:true}).click();assert.equal((await conn.db.select({id:leads.id}).from(leads).where(eq(leads.id,ids[34]!))).length,1)
 await erasure.getByRole('button',{name:'Уничтожить данные',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Уничтожить данные',exact:true}).click();await page.getByRole('alertdialog').waitFor({state:'hidden'});await page.waitForTimeout(300);assert.equal((await conn.db.select({id:leads.id}).from(leads).where(eq(leads.id,ids[34]!))).length,0);checks.push('Privacy destroy cancel/confirm and other-basis block on own synthetic record')
 await page.getByRole('tab',{name:'Сроки хранения',exact:true}).click();await page.getByRole('heading',{name:'Срок уже истёк'}).waitFor();await shot('privacy-retention')
 await ready('/admin/settings','Настройки');await shot('settings');await axe('settings-dark');assert.match(await page.locator('main').innerText(),/mock/)
 const toggle=page.getByRole('switch');const before=await toggle.getAttribute('aria-checked');await toggle.click();await page.waitForTimeout(500);assert.notEqual(await toggle.getAttribute('aria-checked'),before);await toggle.click();await page.waitForTimeout(500)
 await page.getByRole('button',{name:'Повторить',exact:true}).first().click();await page.waitForTimeout(500);assert.equal((await conn.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,tasks[3]!)))[0]?.status,'pending');checks.push('Privacy registration/retention/other basis guard; mock settings switch/retry')
 for(const width of [320,360,390,768,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:900})
  for(const [path,heading]of[['/admin','Обзор'],['/admin/leads','Заявки'],['/admin/privacy','Персональные данные'],['/admin/settings','Настройки']]as const){await ready(path,heading);if(width===390&&path==='/admin/leads'){await shot('leads-mobile');await axe('leads-mobile')}if(width===768&&path==='/admin'){await page.getByRole('button',{name:'Открыть навигацию'}).click();await page.getByRole('dialog',{name:'Навигация',exact:true}).waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'})}}
  await page.goto(base+'/admin/leads/'+ids[0],{waitUntil:'networkidle'});await page.locator('.admin-detail-grid').waitFor();await noOverflow()
  await ready('/admin/login','С возвращением')
 }
 checks.push('8 widths × 6 pages: no global overflow')
 await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'Включить светлую тему',exact:true}).click()
 for(const[path,heading]of[['/admin/login','С возвращением'],['/admin/leads','Заявки'],['/admin/privacy','Персональные данные'],['/admin/settings','Настройки']]as const){await ready(path,heading);await axe(path+'-light')}
 await page.goto(base+'/admin/leads/'+ids[0],{waitUntil:'networkidle'});await page.locator('.admin-detail-grid').waitFor();await axe('detail-light');await page.getByRole('button',{name:'Включить тёмную тему',exact:true}).click();await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.admin-sidebar').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');checks.push('All six pages in light and dark; reduced motion')
 await page.setViewportSize({width:1440,height:1000});await ready('/admin/leads','Заявки')
 await ready('/admin','Обзор')
 await page.route('**/api/admin/v1/leads/search',async route=>{await delay(2000);await route.continue().catch(()=>{/* Context can close after a failed assertion. */})})
 const delayedResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/v1/leads/search')
 await page.goto(base+'/admin/leads',{waitUntil:'domcontentloaded'});await page.getByLabel('Загрузка данных').waitFor();await shot('leads-loading');await delayedResponse;await page.locator('.admin-desktop-table tbody tr').first().waitFor();await page.unroute('**/api/admin/v1/leads/search')
 // Error fixture only: actual database/list checks above are not replaced by a mock.
 await page.route('**/api/admin/v1/leads/search',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Синтетическая недоступность для проверки состояния ошибки.'})}));await page.getByRole('button',{name:'Обновить заявки'}).click();await page.getByRole('alert').waitFor();await shot('leads-error');await page.unroute('**/api/admin/v1/leads/search');await page.getByRole('button',{name:'Повторить',exact:true}).click();await page.getByRole('alert').waitFor({state:'hidden'});checks.push('Inline failure/retry without losing existing data')
 // Let the real central timer fire while editing. Nothing typed may be overwritten.
 await page.goto(base+'/admin/leads/'+ids[0],{waitUntil:'networkidle'});await page.getByLabel('Новая заметка').fill('Несохранённая синтетическая заметка');await page.getByLabel('Приоритет',{exact:true}).selectOption('urgent');const newBefore=Number(await page.locator('.admin-sidebar .admin-count').innerText());await conn.db.update(leads).set({status:'new'}).where(eq(leads.id,ids[1]!));await page.waitForTimeout(46000);assert.equal(Number(await page.locator('.admin-sidebar .admin-count').innerText()),newBefore+1);assert.equal(await page.getByLabel('Новая заметка').inputValue(),'Несохранённая синтетическая заметка');assert.equal(await page.getByLabel('Приоритет',{exact:true}).inputValue(),'urgent');await page.getByLabel('Новая заметка').fill('');await page.getByLabel('Приоритет',{exact:true}).selectOption('high');checks.push('45-second polling updates actual count and preserves card drafts')
 const persisted=await page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage},cookie:document.cookie}));assert(!persisted.includes('@example.test'));assert(!persisted.includes('Синтетическ'));checks.push('No synthetic PII in local/session storage or readable cookies')
 await page.getByRole('button',{name:'Меню пользователя'}).click();await page.getByRole('menuitem',{name:'Выйти из кабинета'}).click();await page.waitForURL(base+'/admin/login');assert.equal((await context.request.get(base+'/api/admin/v1/leads/'+ids[0])).status(),401);assert(!await page.locator('main').innerText().then(t=>t.includes('QA Клиент')));checks.push('Logout clears sensitive UI and protects API')
 assert.deepEqual(errors,[],'Browser JavaScript errors');assert.deepEqual(external,[],'External requests from admin')
 console.log('Admin UI QA passed: '+checks.length+' groups; '+screens.length+' screenshots; '+axeResults.length+' axe scans.')
}catch(e){await page?.screenshot({path:directory+'/failure.png',fullPage:true}).catch(()=>{});throw e}
finally{
 await writeFile(directory+'/results.json',JSON.stringify({screens,checks,axeResults,browserErrors:errors,externalRequests:external},null,2))
 await browser.close();server?.kill('SIGTERM')
 if(ids.length)await conn.db.delete(leads).where(inArray(leads.id,ids))
 if(tasks.length)await conn.db.delete(notificationOutbox).where(inArray(notificationOutbox.id,tasks))
 if(admin){await conn.db.delete(privacyRequests).where(eq(privacyRequests.actorId,admin));await conn.db.delete(auditLogs).where(eq(auditLogs.actorId,admin));await conn.db.delete(users).where(eq(users.id,admin))}
 if(previousSettings)await conn.db.update(notificationSettings).set({enabled:previousSettings.enabled,updatedAt:previousSettings.updatedAt}).where(eq(notificationSettings.key,previousSettings.key));else await conn.db.delete(notificationSettings).where(eq(notificationSettings.key,'telegram'))
 const keys=['login-ip:127.0.0.1','login-account:'+login].map(value=>createHmac('sha256',secret).update(value).digest('hex'))
 await conn.db.delete(rateLimits).where(inArray(rateLimits.key,keys));await ledger(true);await conn.pool.end()
}




