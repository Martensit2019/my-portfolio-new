import{spawnSync}from'node:child_process'
import{readFile,writeFile}from'node:fs/promises'
import assert from'node:assert/strict'
import{eq,inArray,sql}from'drizzle-orm'
import{createDatabase}from'../server/db'
import{backendConfig}from'../server/config'
import{localRealDaemon}from'./backend/notification-worker-policy'
import{leads,notificationOutbox,users}from'../server/db/schema'
const config=backendConfig()
assert(config.TELEGRAM_NOTIFICATION_MODE==='mock'||localRealDaemon(config,false));assert.equal(config.OPERATOR_READINESS_CONFIRMED,false);assert.equal(config.DATA_RESIDENCY_CONFIRMED,false)
const paths=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8',windowsHide:true})
assert.equal(paths.status,0)
const configured=['NUXT_SESSION_PASSWORD','DATA_HMAC_SECRET','TELEGRAM_BOT_TOKEN','TELEGRAM_ADMIN_CHAT_ID','DATABASE_URL','MIGRATION_DATABASE_URL','TEST_DATABASE_URL'].map(key=>process.env[key]).filter((value):value is string=>!!value&&value.length>=6)
for(const key of ['DATABASE_URL','MIGRATION_DATABASE_URL','TEST_DATABASE_URL'])if(process.env[key]){const value=decodeURIComponent(new URL(process.env[key]!).password);if(value.length>=8)configured.push(value)}
let scanned=0;const leaks:string[]=[]
for(const path of paths.stdout.split('\0').filter(Boolean)){
 if(!/\.(vue|ts|js|mjs|json|md|yml|yaml|sql|ps1|txt|css|html|example|toml|conf|sh)$|Dockerfile$/i.test(path))continue
 const text=await readFile(path,'utf8');scanned++;if(configured.some(value=>text.includes(value)))leaks.push(path)
}
assert.deepEqual(leaks,[],'Configured secret present in non-ignored source')
const primary=createDatabase(process.env.DATABASE_URL!),test=createDatabase(process.env.TEST_DATABASE_URL!)
try{
 const identity=await primary.db.execute(sql`select current_database() as database,current_user as role`)
 assert.equal(identity.rows[0]?.database,'portfolio_dev');assert.equal(identity.rows[0]?.role,'portfolio_app')
 const queue=await primary.db.select({status:notificationOutbox.status,count:sql<number>`count(*)::int`}).from(notificationOutbox).groupBy(notificationOutbox.status)
 assert.equal(queue.filter(item=>['pending','processing'].includes(item.status)).reduce((sum,item)=>sum+item.count,0),0)
 const ledger=JSON.parse(await readFile('.data/admin-ui-qa/ledger.json','utf8'))as{cleaned:boolean;admin:string;leadIds:string[];taskIds:string[]}
 assert(ledger.cleaned)
 assert.equal((await test.db.select({id:users.id}).from(users).where(eq(users.id,ledger.admin))).length,0)
 if(ledger.leadIds.length)assert.equal((await test.db.select({id:leads.id}).from(leads).where(inArray(leads.id,ledger.leadIds))).length,0)
 if(ledger.taskIds.length)assert.equal((await test.db.select({id:notificationOutbox.id}).from(notificationOutbox).where(inArray(notificationOutbox.id,ledger.taskIds))).length,0)
 const residuals=await test.db.select({count:sql<number>`count(*)::int`}).from(leads).where(sql`${leads.formId} = 'admin-ui-qa' or (${leads.formId} = 'admin-manual' and ${leads.contact} ~ '^manual-ui-[0-9a-f-]{36}@example[.]test$')`)
 assert.equal(residuals[0]?.count,0,'Old synthetic UI fixture remains in portfolio_test')
 const state={database:'portfolio_dev',role:'portfolio_app',queue,telegramMode:config.TELEGRAM_NOTIFICATION_MODE,productionReadiness:false,ownQaCleaned:true,sourceFilesScanned:scanned,sourceSecretLeaks:0}
 await writeFile('.data/admin-ui-qa/state.json',JSON.stringify(state,null,2));console.log(JSON.stringify(state))
}finally{await primary.pool.end();await test.pool.end()}
