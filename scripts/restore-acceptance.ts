import pg from 'pg'
import { readFile } from 'node:fs/promises'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '../server/db/schema'
import { hashAdminPassword } from '../server/services/passwords'
import { performPrivacyAction } from '../server/services/privacy'
import { assertRestoreIdentity } from './backend/backup-tools'
import { writePrivateLocalFile } from './backend/local-env'

const folder='.data/backup-restore'
const envDigest=createHash('sha256').update(await readFile('.env')).digest('hex')
const state=JSON.parse(await readFile(folder+'/state.json','utf8'))
const qa=JSON.parse(await readFile(folder+'/qa-ids.json','utf8'))
assert(state.restored && state.checked)
assertRestoreIdentity(state.ownerUrl,state.database,state.owner)
const owner=new pg.Client({connectionString:state.ownerUrl,connectionTimeoutMillis:5000,statement_timeout:10000})
const app=new pg.Client({connectionString:state.appUrl,connectionTimeoutMillis:5000,statement_timeout:10000})
const result:Record<string,unknown>={startedAt:new Date().toISOString()}
let previous:Record<string,unknown>={};try{previous=JSON.parse(await readFile(folder+'/acceptance.json','utf8'))}catch{ /* Первый запуск. */ }
if(previous.completed){console.log('Acceptance текущего запуска уже пройден. Повторные изменения восстановленной копии не выполнялись.');process.exit(0)}
let stage='connect',server:ChildProcess|undefined
let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined
let activePage:import('playwright').Page|undefined
const ident=(v:string)=>'"'+v.replaceAll('"','""')+'"'
async function rejected(client:pg.Client,sql:string,expected:string,params:unknown[]=[]) {
  await client.query('BEGIN')
  try {await client.query(sql,params);throw new Error('Операция неожиданно разрешена')}
  catch(error){assert.equal((error as {code?:string}).code,expected)}
  finally{await client.query('ROLLBACK')}
}
async function cli(path:string,args:string[],url:string,ledger:string) {
  return new Promise<string>((ok,fail)=>{
    const child=spawn(process.execPath,['--import','tsx',path,...args],{windowsHide:true,env:{...process.env,APP_ENV:'development',DATABASE_URL:url,MIGRATION_DATABASE_URL:url,ERASURE_LEDGER_PATH:ledger,MAINTENANCE_DATABASE_CONFIRM:state.database,TELEGRAM_NOTIFICATION_MODE:'disabled',BACKUP_AGE_RECIPIENT:''},stdio:['ignore','pipe','pipe']})
    let out='';child.stdout.on('data',chunk=>out+=chunk.toString());child.stderr.resume();child.on('error',()=>fail(new Error('CLI не запущен')));child.on('exit',code=>code===0?ok(out):fail(new Error('CLI завершился с ошибкой')))
  })
}
try {
  await owner.connect();await app.connect()
  const {rows:[identity]}=await owner.query("SELECT current_database() AS database,current_user AS role,host(inet_server_addr()) AS host,shobj_description(oid,'pg_database') marker FROM pg_database WHERE datname=current_database()")
  assert.equal(identity.database,state.database);assert.equal(identity.role,state.owner);assert.equal(identity.host,'127.0.0.1');assert.equal(identity.marker,state.marker)
  stage='permissions'
  const {rows:roles}=await owner.query('SELECT rolname,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=ANY($1)',[[state.owner,state.app]])
  assert.equal(roles.length,2);assert(roles.every(row=>Object.entries(row).every(([k,v])=>k==='rolname'||v===false)))
  const {rows:owners}=await owner.query("SELECT tableowner FROM pg_tables WHERE schemaname IN ('public','drizzle')")
  assert(owners.every(row=>row.tableowner===state.owner))
  await app.query('SELECT id FROM public.leads LIMIT 1')
  await rejected(app,'CREATE TABLE public.restore_forbidden(id integer)','42501')
  await rejected(app,'UPDATE public.audit_logs SET action=action WHERE false','42501')
  await rejected(app,'DELETE FROM public.audit_logs WHERE false','42501')
  await rejected(app,'UPDATE public.consent_versions SET document_content=document_content WHERE false','42501')
  await rejected(app,'TRUNCATE public.leads','42501')
  await rejected(app,"UPDATE public.users SET password_hash='forbidden' WHERE false",'42501')
  for(const database of ['portfolio_dev','portfolio_test']) {
    const url=new URL(state.appUrl);url.pathname='/'+database
    const denied=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:5000})
    try{await assert.rejects(denied.connect(),(error:unknown)=>(error as {code:string}).code==='42501')}finally{await denied.end().catch(()=>{})}
  }
  result.permissions={positiveRead:true,ddlDenied:true,auditMutationDenied:true,consentMutationDenied:true,truncateDenied:true,passwordMutationDenied:true,devTestConnectDenied:true,ownerCorrect:true,adminFlags:false}
  stage='constraints'
  await rejected(owner,"UPDATE public.consent_versions SET document_content=document_content || 'QA'",'P0001')
  await rejected(owner,"UPDATE public.leads SET status='invalid' WHERE id=$1",'23514',[qa.ownLeads[0]])
  await rejected(owner,'UPDATE public.consents SET lead_id=$1 WHERE lead_id=$2','23503',[randomUUID(),qa.ownLeads[0]])
  await rejected(owner,'UPDATE public.leads SET public_number=(SELECT public_number FROM public.leads WHERE id=$1) WHERE id=$2','23505',qa.ownLeads)
  const {rows:triggers}=await owner.query("SELECT tgname,tgenabled FROM pg_trigger WHERE tgrelid='public.consent_versions'::regclass AND NOT tgisinternal")
  assert(triggers.some(row=>row.tgname==='consent_snapshot_integrity'&&row.tgenabled==='O'))
  const {rows:sequences}=await owner.query("SELECT schemaname,sequencename FROM pg_sequences WHERE schemaname IN ('public','drizzle') ORDER BY 1,2")
  assert(sequences.some(row=>row.sequencename==='lead_number_seq'))
  await owner.query('BEGIN')
  const {rows:[migrationNext]}=await owner.query("SELECT nextval('drizzle.__drizzle_migrations_id_seq')::int AS value,(SELECT max(id) FROM drizzle.__drizzle_migrations) AS maximum")
  assert(migrationNext.value>migrationNext.maximum);await owner.query('ROLLBACK')
  result.constraints={immutableTrigger:true,check:true,foreignKey:true,unique:true,sequences:sequences.length,migrationSequence:true}
  stage='sessions-outbox'
  const {rows:oldSessions}=await owner.query('SELECT id,token_hash FROM public.sessions')
  await owner.query('BEGIN');await owner.query('DELETE FROM public.sessions');await owner.query('UPDATE public.users SET session_version=session_version+1')
  await owner.query("INSERT INTO public.notification_settings(key,enabled) VALUES('telegram',false) ON CONFLICT(key) DO UPDATE SET enabled=false")
  await owner.query("UPDATE public.notification_outbox SET status='disabled',lease_token=NULL,locked_until=NULL,processed_at=now(),updated_at=now()")
  await owner.query('COMMIT')
  for(const old of oldSessions) assert.equal((await app.query('SELECT count(*)::int AS n FROM public.sessions WHERE token_hash=$1',[old.token_hash])).rows[0].n,0)
  result.sessions=previous.sessions||{copied:oldSessions.length,invalidated:true,oldHashesCannotAuthenticate:true}
  result.outbox={oldTasks:(await owner.query('SELECT count(*)::int AS n FROM public.notification_outbox')).rows[0].n,disabled:true,workerNotStarted:true}
  stage='app-start'
  const login='restore-qa-'+randomBytes(6).toString('hex'),password=randomBytes(24).toString('base64url')
  const {rows:[user]}=await owner.query('INSERT INTO public.users(login,password_hash) VALUES($1,$2) RETURNING id',[login,await hashAdminPassword(password)])
  const base='http://127.0.0.1:3123'
  const portCheck=(await import('node:net')).createServer();await new Promise<void>((ok,fail)=>{portCheck.once('error',fail);portCheck.listen(3123,'127.0.0.1',()=>portCheck.close(()=>ok()))})
  server=spawn(process.execPath,['.output/server/index.mjs'],{windowsHide:true,stdio:'ignore',env:{...process.env,HOST:'127.0.0.1',PORT:'3123',APP_ENV:'development',APP_BASE_URL:base,DATABASE_URL:state.appUrl,MIGRATION_DATABASE_URL:'',TEST_DATABASE_URL:'',BACKUP_DATABASE_URL:'',NUXT_SESSION_PASSWORD:randomBytes(32).toString('hex'),DATA_HMAC_SECRET:randomBytes(32).toString('hex'),LEAD_COLLECTION_ENABLED:'true',ALLOW_LOCAL_TEST_LEADS:'true',TELEGRAM_NOTIFICATION_MODE:'disabled',TELEGRAM_BOT_TOKEN:'',TELEGRAM_ADMIN_CHAT_ID:'',OPERATOR_READINESS_CONFIRMED:'false',DATA_RESIDENCY_CONFIRMED:'false'}})
  let ready=false;for(let i=0;i<45;i++){try{if((await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){ready=true;break}}catch{ /* Ждём только собственный сервер. */ }await delay(1000)}assert(ready)
  browser=await chromium.launch();const context=await browser.newContext();const page=await context.newPage();activePage=page;const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base+'/admin/login',{waitUntil:'networkidle'});await page.locator('#admin-login').fill(login);await page.locator('#admin-password').fill(password);await page.getByRole('button',{name:'Войти',exact:true}).click();await page.waitForURL(base+'/admin')
  await page.goto(base+'/admin/leads',{waitUntil:'networkidle'});await page.getByRole('heading',{name:'Заявки',exact:true}).waitFor();await page.locator('.admin-pagination').waitFor()
  stage='app-read-write'
  for(const [i,id] of qa.ownLeads.entries()){stage='app-detail-'+i;await page.goto(base+'/admin/leads/'+id,{waitUntil:'networkidle'});await page.getByRole('heading',{name:'Контакт и задача',exact:true}).waitFor();await page.getByRole('heading',{name:'История',exact:true}).waitFor();await page.getByRole('heading',{name:'Внутренние заметки',exact:true}).waitFor();assert.equal(await page.locator('details').count(),1)}
  stage='app-quiz'
  await page.getByRole('heading',{name:'Квиз',exact:true}).waitFor()
  stage='app-update';await page.getByLabel('Статус',{exact:true}).selectOption('contacted');await page.getByLabel('Приоритет',{exact:true}).selectOption('urgent');await page.getByRole('button',{name:'Сохранить',exact:true}).click();await page.getByText('Изменения сохранены.',{exact:true}).waitFor()
  const {rows:[before]}=await owner.query('SELECT max(public_number)::text AS maximum FROM public.leads')
  const email='restored-new-'+randomUUID()+'@example.test'
  stage='app-new-lead';await page.goto(base+'/contacts',{waitUntil:'networkidle'});await page.locator('#lead-method').selectOption('email');await page.locator('#lead-contact').fill(email);await page.locator('#lead-consent').check()
  const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/leads'&&r.request().method()==='POST'),page.locator('.form-submit').click()]);assert.equal(response.status(),201);await page.locator('.form-success').waitFor()
  const {rows:[newLead]}=await owner.query('SELECT id,public_number::text AS number FROM public.leads WHERE contact=$1',[email]);assert(newLead&&BigInt(newLead.number)>BigInt(before.maximum))
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM public.consents WHERE lead_id=$1',[newLead.id])).rows[0].n,1)
  assert.equal((await owner.query("SELECT count(*)::int AS n FROM public.notification_outbox WHERE status IN ('pending','processing')")).rows[0].n,0)
  await page.goto(base+'/admin',{waitUntil:'networkidle'});await page.getByRole('button',{name:'Выйти',exact:true}).click();await page.waitForURL(base+'/admin/login');assert.equal((await context.request.get(base+'/api/admin/v1/leads')).status(),401);assert.deepEqual(errors,[])
  result.application={port:3123,health:true,login:true,list:true,twoRestoredDetails:true,quiz:true,consents:true,history:true,notes:true,statusPriorityWrite:true,newLead:true,newNumberGreaterThanMaximum:true,logout401:true,jsErrors:0,qaAdminCreated:true}
  await browser.close();browser=undefined;server.kill('SIGTERM');await new Promise<void>(ok=>server!.once('exit',()=>ok()));server=undefined
  stage='privacy-later-source'
  // Собственная изолированная ветка «источник после backup»: public остаётся старой восстановленной копией.
  const later='restore_later_qa'
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM pg_namespace WHERE nspname=$1',[later])).rows[0].n,0)
  await owner.query('CREATE SCHEMA '+ident(later))
  const {rows:tables}=await owner.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
  for(const {tablename} of tables) await owner.query(`CREATE TABLE ${ident(later)}.${ident(tablename)} (LIKE public.${ident(tablename)} INCLUDING ALL)`)
  // Копируются только собственная QA-заявка и её зависимости. Для actor используется новый QA-admin.
  await owner.query(`INSERT INTO ${later}.users SELECT * FROM public.users WHERE id=$1`,[user.id])
  await owner.query(`INSERT INTO ${later}.consent_versions SELECT * FROM public.consent_versions`)
  await owner.query(`INSERT INTO ${later}.leads SELECT * FROM public.leads WHERE id=$1`,[qa.ownLeads[0]])
  for(const table of ['consents','lead_events','lead_notes','idempotency_keys','privacy_requests']) await owner.query(`INSERT INTO ${later}.${ident(table)} SELECT * FROM public.${ident(table)} WHERE lead_id=$1`,[qa.ownLeads[0]])
  for(const [table,column] of [['lead_events','actor_id'],['lead_notes','author_id'],['privacy_requests','actor_id']]) await owner.query(`UPDATE ${later}.${ident(table!)} SET ${ident(column!)}=$1`,[user.id])
  const {rows:foreignKeys}=await owner.query("SELECT c.conname,t.relname AS tablename,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND c.contype='f'")
  await owner.query('SET search_path TO '+ident(later)+', public')
  for(const fk of foreignKeys) await owner.query(`ALTER TABLE ${ident(later)}.${ident(fk.tablename)} ADD CONSTRAINT ${ident(fk.conname)} ${fk.definition.replaceAll('public.',ident(later)+'.')}`)
  const {rows:[request]}=await owner.query(`SELECT id FROM ${later}.privacy_requests WHERE lead_id=$1`,[qa.ownLeads[0]])
  const db=drizzle(owner,{schema});await performPrivacyAction(db,request.id,{action:'destroy',confirm:true},user.id)
  assert.equal((await owner.query(`SELECT count(*)::int AS n FROM ${later}.leads WHERE id=$1`,[qa.ownLeads[0]])).rows[0].n,0)
  await owner.query('RESET search_path')
  const sourceUrl=new URL(state.ownerUrl);sourceUrl.searchParams.set('options','-c search_path='+later+',public')
  const ledger=(await import('node:path')).resolve(folder,'later-erasure-ledger.json')
  await cli('scripts/export-erasure-ledger.ts',[],sourceUrl.toString(),ledger)
  const contents=JSON.parse(await readFile(ledger,'utf8'));assert.deepEqual(contents.leadIds,[qa.ownLeads[0]])
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM public.leads WHERE id=$1',[qa.ownLeads[0]])).rows[0].n,1)
  stage='privacy-replay'
  const dry=JSON.parse((await cli('scripts/replay-erasure.ts',[],state.ownerUrl,ledger)).trim());assert.equal(dry.dryRun,true)
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM public.leads WHERE id=$1',[qa.ownLeads[0]])).rows[0].n,1)
  await cli('scripts/replay-erasure.ts',['--apply'],state.ownerUrl,ledger)
  for(const table of ['leads','consents','lead_events','lead_notes','idempotency_keys']) assert.equal((await owner.query(`SELECT count(*)::int AS n FROM public.${ident(table)} WHERE ${table==='leads'?'id':'lead_id'}=$1`,[qa.ownLeads[0]])).rows[0].n,0)
  const {rows:[privacy]}=await owner.query('SELECT lead_id,status,identity_verification,basis_review FROM public.privacy_requests WHERE id=$1',[qa.ownPrivacy[0]])
  assert.equal(privacy.lead_id,null);assert.equal(privacy.status,'completed');assert.equal(privacy.basis_review,'Данные уничтожены.')
  const tombstones=async()=>(await owner.query("SELECT count(*)::int AS n FROM public.audit_logs WHERE action='privacy_destroyed' AND target_id=$1",[qa.ownLeads[0]])).rows[0].n
  assert.equal(await tombstones(),1);await cli('scripts/replay-erasure.ts',['--apply'],state.ownerUrl,ledger);assert.equal(await tombstones(),1)
  const nextLedger=(await import('node:path')).resolve(folder,'reexport-erasure-ledger.json');await cli('scripts/export-erasure-ledger.ts',[],state.ownerUrl,nextLedger);assert(JSON.parse(await readFile(nextLedger,'utf8')).leadIds.includes(qa.ownLeads[0]))
  result.privacy={laterSource:'isolated restore_later_qa schema, own synthetic record only',realPrivacyDestroy:true,cliExport:true,oldCopyStillPresentBeforeReplay:true,dryRunNoMutation:true,applyDeletedDependencies:true,privacyScrubbed:true,tombstoneCount:1,repeatIdempotent:true,reexportIncludesTombstone:true}
  assert.equal(createHash('sha256').update(await readFile('.env')).digest('hex'),envDigest)
  result.completed=true;result.completedAt=new Date().toISOString();result.envUnchanged=true
  console.log('Acceptance пройден: реальные запреты прав/целостности, браузер на восстановленной БД, sequence, отзыв сессий, отключённый outbox и два privacy replay.')
} catch(error){result.failedStage=stage;result.failureCode=(error as {code?:string}).code??(error as Error).name;result.failureSummary=(error as Error).message.split('\n')[0];if(activePage&&!activePage.isClosed()){await activePage.screenshot({path:folder+'/acceptance-failure.png',fullPage:true}).catch(()=>{});result.visibleHeadings=await activePage.getByRole('heading').allTextContents();result.visibleErrors=await activePage.locator('.admin-error,.form-error').allTextContents()}console.error('Acceptance остановлен на этапе '+stage+'; секреты и SQL скрыты.');process.exitCode=1}
finally {
  await browser?.close();if(server){server.kill('SIGTERM');await delay(1000)}
  await app.end().catch(()=>{});await owner.end().catch(()=>{})
  await writePrivateLocalFile(folder+'/acceptance.json',JSON.stringify(result,null,2))
}
