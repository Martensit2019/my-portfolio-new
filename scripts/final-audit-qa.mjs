import { spawn } from 'node:child_process'
import { mkdir, writeFile, cp, readFile, stat } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
const directory='.data/final-technical-audit/after'
const testName=decodeURIComponent(new URL(process.env.TEST_DATABASE_URL||'postgresql://localhost/missing').pathname.slice(1))
if(!testName.endsWith('_test')||testName!==process.env.TEST_DATABASE_CONFIRM) throw new Error('Public QA requires the confirmed test database for SSR consent, with collection disabled')
await mkdir(directory,{recursive:true})
const results=[]
async function run(name,args,extra={}){
 const log=createWriteStream(`${directory}/${name}.log`),start=Date.now()
 const code=await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,args,{windowsHide:true,env:{...process.env,...extra},stdio:['ignore','pipe','pipe']})
  child.stdout.pipe(log,{end:false});child.stderr.pipe(log,{end:false})
  child.once('error',reject);child.once('exit',code=>{log.end();resolve(code)})
 })
 results.push({name,code,milliseconds:Date.now()-start})
 await writeFile(directory+'/qa-checks.json',JSON.stringify(results,null,2))
 console.log(JSON.stringify(results.at(-1)))
}
if (process.argv.includes('--resume-public')) {
 const previous=JSON.parse(await readFile(directory+'/qa-checks.json','utf8'))
 const built=(await stat('.output/server/index.mjs')).mtimeMs
 for(const name of ['e2e','admin-ui']) {
  const result=previous.find(row=>row.name===name&&row.code===0)
  if(!result || (await stat(`${directory}/${name}.log`)).mtimeMs < built) throw new Error('Resume requires passing E2E/admin for this build')
  results.push(result)
 }
} else {
 await run('e2e',['--env-file-if-exists=.env','--import','tsx','scripts/backend-e2e.ts','--production'])
 await cp('test-results/backend',directory+'/screenshots/backend',{recursive:true})
 await run('admin-ui',['--env-file-if-exists=.env','--import','tsx','scripts/admin-ui-qa.ts','--production'],{ADMIN_QA_OUTPUT:directory+'/screenshots/admin'})
}
const port=3128,base=`http://127.0.0.1:${port}`
await new Promise((resolve,reject)=>{const probe=createServer();probe.once('error',reject);probe.listen(port,'127.0.0.1',()=>probe.close(resolve))})
const log=createWriteStream(directory+'/qa-preview.log')
const preview=spawn(process.execPath,['.output/server/index.mjs'],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,HOST:'127.0.0.1',PORT:String(port),NITRO_HOST:'127.0.0.1',NITRO_PORT:String(port),APP_ENV:'test',APP_BASE_URL:base,DATABASE_URL:process.env.TEST_DATABASE_URL||'',LEAD_COLLECTION_ENABLED:'false',TELEGRAM_NOTIFICATION_MODE:'mock',TELEGRAM_BOT_TOKEN:'',TELEGRAM_ADMIN_CHAT_ID:'',NUXT_PUBLIC_ANALYTICS_ENABLED:'false',NUXT_PUBLIC_METRIKA_ID:'',NUXT_PUBLIC_SITE_INDEXABLE:'false'}})
preview.stdout.pipe(log,{end:false});preview.stderr.pipe(log,{end:false})
try{
 let ready=false
 for(let i=0;i<40;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break}}catch{/*startup*/}await delay(500)}
 if(!ready)throw new Error('Owned QA preview unavailable')
 const extra={TEST_BASE_URL:base}
 for(const [name,script]of [['security','security-check.mjs'],['browser','browser-check.mjs'],['quiz','quiz-check.mjs'],['accessibility','accessibility-check.mjs'],['themes','theme-check.mjs'],['ux','ux-check.mjs'],['trust','trust-check.mjs'],['cross-browser','final-audit-engines.mjs']])await run(name,['scripts/'+script],extra)
 const readyResponse=await fetch(base+'/api/health/ready')
 await writeFile(directory+'/health.json',JSON.stringify({liveness:(await fetch(base+'/api/health')).status,dependencyReadinessWithTestDatabase:readyResponse.status,body:await readyResponse.json()},null,2))
 await cp('test-results',directory+'/test-results',{recursive:true})
}finally{
 const exited=preview.exitCode===null?new Promise(resolve=>preview.once('exit',resolve)):Promise.resolve()
 preview.kill();await exited;log.end()
}
await run('legal-preview',['--env-file-if-exists=.env','--import','tsx','scripts/legal-preview-check.ts'])
await cp('.data/legal-pd-qa/network-report.json',directory+'/legal-network.json')
await run('final-state',['--env-file-if-exists=.env','--import','tsx','scripts/legal-state-check.ts'])
await cp('.data/legal-pd-qa/final-state.json',directory+'/final-state.json')
process.exitCode=results.some(row=>row.code!==0)?1:0
