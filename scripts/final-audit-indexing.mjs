// A virtual Host on an owned loopback server; no DNS changes or external HTTP calls.
import { spawn } from 'node:child_process'
import http from 'node:http'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const port=3141,host='seo-check.example.org',origin='https://'+host
await new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(port,'127.0.0.1',()=>s.close(resolve))})
const child=spawn(process.execPath,['.output/server/index.mjs'],{windowsHide:true,stdio:'ignore',env:{...process.env,HOST:'127.0.0.1',PORT:String(port),NITRO_HOST:'127.0.0.1',NITRO_PORT:String(port),APP_ENV:'test',DATABASE_URL:'',LEAD_COLLECTION_ENABLED:'false',TELEGRAM_NOTIFICATION_MODE:'mock',TELEGRAM_BOT_TOKEN:'',TELEGRAM_ADMIN_CHAT_ID:'',NUXT_PUBLIC_SITE_URL:origin,NUXT_PUBLIC_SITE_INDEXABLE:'true',NUXT_PUBLIC_ANALYTICS_ENABLED:'false',NUXT_PUBLIC_METRIKA_ID:''}})
const results=[]
function request(path,hostname=host){return new Promise((resolve,reject)=>{const r=http.get(`http://127.0.0.1:${port}`+path,{headers:{Host:hostname,'X-Forwarded-Proto':'https'}},response=>{let body='';response.on('data',data=>body+=data);response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body}))});r.on('error',reject)})}
try{
 let ready=false
 for(let i=0;i<40;i++){try{if((await request('/api/health')).status===200){ready=true;break}}catch{/*startup*/}await delay(500)}
 assert(ready)
 const root=await request('/')
 assert.equal(root.status,200)
 assert.match(root.body,/name="robots" content="index, follow"/)
 assert(root.body.includes(`rel="canonical" href="${origin}/"`))
 for(const path of ['/portfolio','/services/websites','/portfolio/emilia','/contacts']){
  const response=await request(path+'?utm_source=synthetic')
  assert.equal(response.status,200)
  assert(response.body.includes(`rel="canonical" href="${origin}${path}"`))
  assert(response.body.includes(`property="og:url" content="${origin}${path}"`))
  results.push({path,status:response.status,canonical:origin+path})
 }
 const sitemap=await request('/sitemap.xml')
 const locations=[...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])
 assert.equal(locations.length,17)
 assert.equal(new Set(locations).size,17)
 assert(locations.every(url=>url.startsWith(origin+'/')&&!/\/admin|\/api|\/privacy|\/consent/.test(url)))
 const robots=await request('/robots.txt');assert(robots.body.includes('Sitemap: '+origin+'/sitemap.xml'))
 for(const path of ['/privacy','/consent'])assert.match((await request(path)).body,/name="robots" content="noindex, nofollow"/)
 const alias=await request('/portfolio/emilia?x=1','www.'+host)
 assert.equal(alias.status,301);assert.equal(alias.headers.location,origin+'/portfolio/emilia?x=1')
 const preview=await request('/','preview.invalid')
 assert.equal(preview.headers['x-robots-tag'],'noindex, nofollow')
 await writeFile('.data/final-technical-audit/after/indexing-simulation.json',JSON.stringify({testOnly:true,externalRequests:0,realDomainConfirmed:false,origin,results,sitemapLocations:locations,robots:robots.body,aliasRedirect:alias.headers.location,draftLegalNoindex:true},null,2))
 console.log('Controlled-origin indexing, canonical, OG, sitemap and alias checks passed; no external requests.')
}finally{const ended=child.exitCode===null?new Promise(resolve=>child.once('exit',resolve)):Promise.resolve();child.kill();await ended}
