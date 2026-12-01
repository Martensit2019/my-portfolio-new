import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { randomBytes,randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { eq } from 'drizzle-orm'
import { createDatabase } from '../server/db'
import { backendConfig } from '../server/config'
import { users,leads,consents,notificationOutbox,privacyRequests } from '../server/db/schema'
import { hashAdminPassword } from '../server/services/passwords'
import { registerPrivacyRequest,performPrivacyAction } from '../server/services/privacy'
import { getQuizQuestions,quizEntry } from '../shared/quiz'
import { writePrivateLocalFile } from './backend/local-env'
import { validPrivateChatId,validBotToken } from '../server/services/telegram-api'

const folder='.data/telegram'
const ownLeads:string[]=[],ownTasks:string[]=[]
const proof:Record<string,unknown>={startedAt:new Date().toISOString(),realNotifications:0}
let connection:ReturnType<typeof createDatabase>|undefined,browser:Awaited<ReturnType<typeof chromium.launch>>|undefined,adminId='',stage='configuration',proofWritable=false
let activePage:import('playwright').Page|undefined
try{
  if(!process.argv.includes('--send'))throw new Error('EXPLICIT_SEND_REQUIRED')
  const config=backendConfig(),identity=new URL(process.env.DATABASE_URL!)
  assert.equal(config.APP_ENV,'development');assert.equal(identity.hostname,'127.0.0.1');assert.equal(identity.pathname,'/portfolio_dev');assert.equal(config.TELEGRAM_NOTIFICATION_MODE,'mock')
  assert(validBotToken(config.TELEGRAM_BOT_TOKEN)&&validPrivateChatId(config.TELEGRAM_ADMIN_CHAT_ID))
  assert.equal(JSON.parse(await readFile('.data/telegram-binding.json','utf8')).botUsername.toLowerCase(),'spichakleadsbot')
  try{await readFile(folder+'/live-proof.json');throw new Error('LIVE_RUN_EXISTS_INSPECT_BEFORE_RETRY')}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error}
  proofWritable=true
  connection=createDatabase(process.env.MIGRATION_DATABASE_URL!)
  const migration=new URL(process.env.MIGRATION_DATABASE_URL!);assert.equal(migration.hostname,'127.0.0.1');assert.equal(migration.pathname,'/portfolio_dev')
  const {rows:[actual]}=await connection.pool.query('SELECT current_database() AS database,current_user AS role')
  assert.equal(actual.database,'portfolio_dev');assert.equal(actual.role,'portfolio_migrator')
  const before=await connection.db.select().from(notificationOutbox)
  assert(before.every(row=>!['pending','processing'].includes(row.status)),'UNKNOWN_QUEUE')
  const baseline=new Set(before.map(row=>row.id))
  const login='telegram-qa-'+randomUUID(),password=randomBytes(24).toString('hex')
  const [admin]=await connection.db.insert(users).values({login,passwordHash:await hashAdminPassword(password)}).returning({id:users.id});adminId=admin!.id
  await writePrivateLocalFile(folder+'/live-owned.json',JSON.stringify({ownLeads,ownTasks,adminId}))
  browser=await chromium.launch();const context=await browser.newContext();const page=await context.newPage(),base='http://127.0.0.1:3000'
  activePage=page;page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(90000)
  assert.equal((await fetch(base+'/api/health')).status,200)
  for(const quiz of [false,true]){
    const email=`telegram-qa-${randomUUID()}@example.test`
    stage=quiz?'quiz-ui':'form-ui'
    if(!quiz){await page.goto(base+'/contacts',{waitUntil:'networkidle'});await page.locator('#lead-method').selectOption('email');await page.locator('#lead-contact').fill(email);await page.locator('#lead-consent').check()}
    else{
      await page.goto(base,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Разобраться с задачей',exact:true}).click()
      const answers=[quizEntry.options[0]!];while(answers.length<5)answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
      for(const answer of answers){await page.locator('.quiz-options').getByText(answer,{exact:true}).click();await page.locator('.quiz-next').click()}
      await page.locator('.quiz-next-step button').click();await page.locator('#quiz-method').selectOption('email');await page.locator('#quiz-contact').fill(email);await page.locator('#quiz-consent').check()
    }
    stage=quiz?'quiz-submit':'form-submit'
    const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/leads'&&r.request().method()==='POST'),page.locator(quiz?'.quiz-contact .form-submit':'.form-submit').click()]);proof.lastHttpStatus=response.status();assert.equal(response.status(),201)
    const [lead]=await connection.db.select().from(leads).where(eq(leads.contact,email));assert(lead);ownLeads.push(lead.id)
    assert.equal((await connection.db.select().from(consents).where(eq(consents.leadId,lead.id))).length,1);if(quiz)assert(lead.quizAnswers)
    const current=await connection.db.select().from(notificationOutbox),created=current.filter(row=>!baseline.has(row.id)&&!ownTasks.includes(row.id));assert.equal(created.length,1);assert.equal(created[0]!.status,'pending')
    const taskId=created[0]!.id;ownTasks.push(taskId)
    await writePrivateLocalFile(folder+'/live-owned.json',JSON.stringify({ownLeads,ownTasks,adminId}))
    stage=quiz?'quiz-worker':'form-worker'
    await new Promise<void>((ok,fail)=>{
      const worker=spawn(process.execPath,['--import','tsx','scripts/notification-worker.ts','--once','--task-id='+taskId],{windowsHide:true,stdio:'ignore',env:{...process.env,TELEGRAM_NOTIFICATION_MODE:'real'}})
      worker.once('error',()=>fail(new Error('WORKER_START_FAILED')));worker.once('exit',code=>code===0?ok():fail(new Error('WORKER_NOT_CONFIRMED')))
    })
    const [task]=await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,taskId));assert.equal(task?.status,'sent');assert.equal(task?.attempts,1)
    proof.realNotifications=Number(proof.realNotifications)+1
    proof[quiz?'quiz':'form']={http:201,leadStored:true,consentStored:true,workerMode:'real',scopedTask:true,status:'sent',attempts:1,messageIdValidatedByTransport:true}
    await writePrivateLocalFile(folder+'/live-progress.json',JSON.stringify(proof,null,2))
  }
  stage='admin-check';await page.goto(base+'/admin/login',{waitUntil:'networkidle'});await page.locator('#admin-login').fill(login);await page.locator('#admin-password').fill(password);await page.getByRole('button',{name:'Войти',exact:true}).click();await page.waitForURL(base+'/admin')
  for(const id of ownLeads){await page.goto(base+'/admin/leads/'+id,{waitUntil:'networkidle'});await page.getByRole('heading',{name:'Контакт и задача',exact:true}).waitFor();assert.equal(await page.locator('details').count(),1)}
  await page.getByRole('heading',{name:'Квиз',exact:true}).waitFor();await page.goto(base+'/admin/settings',{waitUntil:'networkidle'});await page.getByRole('heading',{name:'Последние задачи',exact:true}).waitFor()
  const session=await (await context.request.get(base+'/api/admin/v1/notifications')).json();for(const id of ownTasks)assert(session.items.some((row:{id:string;status:string;attempts:number})=>row.id===id&&row.status==='sent'&&row.attempts===1))
  proof.adminDetailsConfirmed=true;proof.notificationOverviewConfirmed=true
  await page.getByRole('button',{name:'Выйти',exact:true}).click();await page.waitForURL(base+'/admin/login')
  for(const id of ownLeads){const request=await registerPrivacyRequest(connection.db,{leadId:id,requestType:'erasure',identityVerification:'Собственная синтетическая Telegram QA-запись.',basisReview:'Собственный тест завершён, иных оснований нет.',otherBasis:false},adminId);await performPrivacyAction(connection.db,request.id,{action:'destroy',confirm:true},adminId);await connection.db.delete(privacyRequests).where(eq(privacyRequests.id,request.id))}
  for(const id of ownTasks)await connection.db.delete(notificationOutbox).where(eq(notificationOutbox.id,id))
  await connection.db.delete(users).where(eq(users.id,adminId));adminId=''
  proof.syntheticCleanup=true;proof.completed=true;proof.receivedByOwner='pending confirmation';proof.completedAt=new Date().toISOString()
  console.log('Две реальные цепочки прошли: форма и квиз → PostgreSQL → отдельный scoped real-worker → Telegram ok/message_id → sent. Собственные QA-записи очищены.')
}catch(error){proof.completed=false;proof.stage=stage;proof.errorName=(error as Error).name;proof.error=error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'CHECK_FAILED';if(activePage&&!activePage.isClosed())await activePage.screenshot({path:folder+'/live-failure.png',fullPage:true}).catch(()=>{});process.stderr.write('Реальная цепочка не подтверждена полностью на этапе '+stage+'; подробности без секретов сохранены в закрытом каталоге. Не повторяйте отправку вслепую.\n');process.exitCode=1}
finally{await browser?.close();await connection?.pool.end();if(proofWritable)await writePrivateLocalFile(folder+'/live-proof.json',JSON.stringify(proof,null,2))}
