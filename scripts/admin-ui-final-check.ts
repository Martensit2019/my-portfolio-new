import{spawn,type ChildProcess}from'node:child_process'
import{mkdir,writeFile,readFile}from'node:fs/promises'
import{setTimeout as delay}from'node:timers/promises'
import assert from'node:assert/strict'
import{existsSync}from'node:fs'

// Run only after the UI QA server has stopped. Nuxt shares its generated directory.
const directory='.data/admin-ui-qa',results:{name:string;code:number}[]=[]
const uiRemaining=process.argv.includes('--ui-remaining'),remaining=process.argv.includes('--remaining')||uiRemaining
if(remaining){const previous=JSON.parse(await readFile(directory+'/checks.json','utf8'))as typeof results;await writeFile(directory+'/checks-initial.json',JSON.stringify(previous,null,2));results.push(...previous.filter(item=>!['e2e','build','security','legacy-ui-fixtures'].includes(item.name)))}
const npmCli=[process.env.npm_execpath,process.env.APPDATA+'/npm/node_modules/npm/bin/npm-cli.js','C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js'].find((path):path is string=>!!path&&existsSync(path))
assert(npmCli,'npm CLI not found')
await mkdir(directory,{recursive:true})
async function command(name:string,args:string[],extra:NodeJS.ProcessEnv={}){
 console.log('Checking '+name+'…')
 const child=spawn(process.execPath,args,{windowsHide:true,env:{...process.env,...extra},stdio:['ignore','pipe','pipe']})
 let output='';child.stdout.on('data',chunk=>{output+=chunk});child.stderr.on('data',chunk=>{output+=chunk})
 const code=await new Promise<number>(resolve=>child.on('exit',value=>resolve(value??1)))
 await writeFile(directory+'/'+name+'.log',output)
 results.push({name,code});await writeFile(directory+'/checks.json',JSON.stringify(results,null,2))
 if(code)console.log(output.slice(-7500))
 assert.equal(code,0,name+' failed; see protected log')
 console.log(name+' passed')
}
let preview:ChildProcess|undefined
try{
 if(uiRemaining){await command('admin-ui',[npmCli,'run','test:admin-ui']);await command('typecheck',[npmCli,'run','typecheck']);await command('lint',[npmCli,'run','lint'])}
 if(!remaining){
 await command('admin-ui',[npmCli,'run','test:admin-ui'])
 await command('test',[npmCli,'test'])
 await command('integration',[npmCli,'run','test:integration'])
 await command('typecheck',[npmCli,'run','typecheck'])
 await command('lint',[npmCli,'run','lint'])
 }
 await command('e2e',[npmCli,'run','test:e2e'])
 await command('build',[npmCli,'run','build'])
 const base='http://127.0.0.1:3101'
 preview=spawn(process.execPath,['.output/server/index.mjs'],{windowsHide:true,stdio:'ignore',env:{...process.env,HOST:'127.0.0.1',PORT:'3101',APP_ENV:'development',APP_BASE_URL:base,LEAD_COLLECTION_ENABLED:'false',TELEGRAM_NOTIFICATION_MODE:'disabled'}})
 let available=false
 for(let i=0;i<30;i++){try{if((await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)})).ok){available=true;break}}catch{ /* Wait for the owned loopback server. */ }await delay(1000)}assert(available,'Production preview not ready')
 await command('security',[npmCli,'run','test:security'],{TEST_BASE_URL:base})
 await command('legacy-ui-fixtures',['scripts/backend/admin-ui-check.mjs'],{E2E_BASE_URL:base})
}finally{preview?.kill('SIGTERM')}

