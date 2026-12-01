import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'
const dir = '.data/final-technical-audit'
await mkdir(dir,{recursive:true})
const images=[],archives=[],hashes=new Map(),assets=[]
const roots=['emilia','muztorgpro','togreece','alpek','pod','dogs']
async function walk(directory){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const path=directory+'/'+entry.name
  if(entry.isDirectory()){await walk(path);continue}
  const bytes=(await stat(path)).size
  assets.push({path,bytes})
  if(/\.(webp|png|jpe?g|avif|gif|svg)$/i.test(path)){
   const buffer=await readFile(path),hash=createHash('sha256').update(buffer).digest('hex')
   hashes.set(hash,[...(hashes.get(hash)||[]),path])
   if(!roots.some(root=>path.startsWith('public/'+root+'/'))){
    const metadata=await sharp(buffer).metadata().catch(()=>({}))
    images.push({path,bytes,format:metadata.format,width:metadata.width,height:metadata.height,svgScript:/\.svg$/i.test(path)&&/<script\b|\bonload\s*=/i.test(buffer.toString())})
   }
  }
  if(roots.some(root=>path.startsWith('public/'+root+'/')) && /\.(html?|js|json|css)$/i.test(path)){
   const text=await readFile(path,'utf8')
   const counts={emailLike:(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[]).length,telephoneLinks:(text.match(/href\s*=\s*["']tel:/gi)||[]).length,externalScripts:(text.match(/<script[^>]+src\s*=\s*["']https?:\/\//gi)||[]).length,forms:(text.match(/<form\b/gi)||[]).length,iframes:(text.match(/<iframe\b/gi)||[]).length,httpReferences:(text.match(/http:\/\//g)||[]).length,trackingSnippets:(text.match(/mc\.yandex|google-analytics|gtag\(|fbq\(/gi)||[]).length}
   if(Object.values(counts).some(Boolean))archives.push({path,bytes,...counts,contacts:'Values withheld; pattern match is not a legal determination',publicationRights:'Requires owner review'})
  }
 }
}
await walk('public')
await writeFile(dir+'/asset-inventory.json',JSON.stringify({images:images.sort((a,b)=>b.bytes-a.bytes),duplicates:[...hashes.values()].filter(paths=>paths.length>1),largestAssets:assets.sort((a,b)=>b.bytes-a.bytes).slice(0,30),archiveFindings:archives},null,2))
const lock=JSON.parse(await readFile('package-lock.json','utf8'))
const versions=Object.fromEntries(['nuxt','vue','nitropack','h3','drizzle-orm','pg','tailwindcss','shadcn-nuxt','reka-ui','typescript','playwright','lighthouse','axe-core','@fontsource-variable/manrope'].map(name=>[name,lock.packages['node_modules/'+name]?.version]))
const git=spawnSync('git',['status','--porcelain=v1'],{encoding:'utf8',windowsHide:true})
await writeFile(dir+'/environment.json',JSON.stringify({date:new Date().toISOString(),node:process.version,platform:process.platform,versions,gitStatus:git.stdout,primaryBase:'http://127.0.0.1:3000'},null,2))
console.log('Asset and archive inventory saved; contact values withheld.')
