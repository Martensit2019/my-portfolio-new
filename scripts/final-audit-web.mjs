// Only owned loopback previews; never enables production collection or external analytics.
import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { mkdir, writeFile, readdir, stat, readFile } from 'node:fs/promises'
import { gzipSync, brotliCompressSync } from 'node:zlib'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'node:net'
import { chromium } from 'playwright'
import { launch } from 'chrome-launcher'
import lighthouse from 'lighthouse'
import assert from 'node:assert/strict'
const phase = process.argv[2] || 'baseline'
if (!['baseline', 'after'].includes(phase)) throw new Error('Expected baseline or after')
const dir = `.data/final-technical-audit/${phase}`
await mkdir(dir, { recursive: true })
const port = 3127, base = `http://127.0.0.1:${port}`
await new Promise((resolve, reject) => { const probe = createServer(); probe.once('error', reject); probe.listen(port, '127.0.0.1', () => probe.close(resolve)) })
const log = createWriteStream(`${dir}/preview.log`)
const child = spawn(process.execPath, ['.output/server/index.mjs'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, APP_ENV: 'test', APP_BASE_URL: base, HOST: '127.0.0.1', PORT: String(port), NITRO_HOST: '127.0.0.1', NITRO_PORT: String(port), DATABASE_URL: '', LEAD_COLLECTION_ENABLED: 'false', ALLOW_LOCAL_TEST_LEADS: 'false', OPERATOR_READINESS_CONFIRMED: 'false', DATA_RESIDENCY_CONFIRMED: 'false', TELEGRAM_NOTIFICATION_MODE: 'mock', TELEGRAM_BOT_TOKEN: '', TELEGRAM_ADMIN_CHAT_ID: '', NUXT_PUBLIC_ANALYTICS_ENABLED: 'false', NUXT_PUBLIC_METRIKA_ID: '', NUXT_PUBLIC_SITE_INDEXABLE: 'false' } })
child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false })
let browser, chrome
const save = (name, data) => writeFile(`${dir}/${name}.json`, JSON.stringify(data, null, 2))
try {
  let ready = false
  for (let i = 0; i < 40; i++) { try { if ((await fetch(base + '/api/health')).ok) { ready = true; break } } catch { /* Startup */ } await delay(500) }
  if (!ready) throw new Error('Owned preview did not start')
  const bundles = []
  for (const entry of await readdir('.output/public/_nuxt')) {
    if (!/\.(js|css)$/.test(entry)) continue
    const buffer = await readFile('.output/public/_nuxt/' + entry)
    bundles.push({ file: entry, bytes: buffer.length, gzip: gzipSync(buffer).length, brotli: brotliCompressSync(buffer).length })
  }
  let outputBytes = 0, outputFiles = 0
  async function size(path) { for (const item of await readdir(path, { withFileTypes: true })) { const target = path + '/' + item.name; if (item.isDirectory()) await size(target); else { outputBytes += (await stat(target)).size; outputFiles++ } } }
  await size('.output')
  await save('bundle', { outputBytes, outputFiles, bundles: bundles.sort((a,b) => b.bytes-a.bytes) })
  browser = await chromium.launch()
  const context = await browser.newContext()
  const page = await context.newPage()
  const pages = ['/', '/portfolio', '/services/websites', '/services/automation', '/for-agencies', '/contacts', '/privacy', '/consent', ...['turbohub','kep','galochka','rpabot','emilia','togreece','alpek','muztorgpro','pod','dogs','sudoku'].map(slug => '/portfolio/' + slug)]
  const seo = [], links = new Map(), errors = []
  page.on('pageerror', error => errors.push({ type: 'pageerror', message: error.message }))
  page.on('console', message => { if (['warning','error'].includes(message.type())) errors.push({ type: message.type(), message: message.text() }) })
  const network = [], hosts = {}
  context.on('request', request => { const u = new URL(request.url()); if (!['data:','blob:'].includes(u.protocol) && u.origin !== base) hosts[u.hostname] = (hosts[u.hostname] || 0) + 1 })
  for (const path of pages) {
    // DOMParser in a blank page parses the actual HTTP HTML, without executing its JS.
    const response = await fetch(base + path), html = await response.text()
    const parsed = await page.evaluate(html => {
      const d = new DOMParser().parseFromString(html, 'text/html')
      const meta = selector => d.querySelector(selector)?.getAttribute('content') || ''
      return { title: d.title, description: meta('meta[name="description"]'), canonical: [...d.querySelectorAll('link[rel="canonical"]')].map(el=>el.getAttribute('href')), robots: meta('meta[name="robots"]'), h1: [...d.querySelectorAll('h1')].map(el=>el.textContent), headings: [...d.querySelectorAll('h2,h3')].map(el=>({tag:el.tagName,text:el.textContent})), mainTextLength: d.querySelector('main')?.textContent?.length || 0, og: Object.fromEntries([...d.querySelectorAll('meta[property^="og:"]')].map(el=>[el.getAttribute('property'),el.getAttribute('content')])), jsonLd: [...d.querySelectorAll('script[type="application/ld+json"]')].map(el=>{try{return JSON.parse(el.textContent)}catch{return 'INVALID_JSON'}}), links: [...d.querySelectorAll('a[href]')].map(el=>({href:el.getAttribute('href'),target:el.getAttribute('target'),rel:el.getAttribute('rel')})), ids: [...d.querySelectorAll('[id]')].map(el=>el.id), imagesWithoutAlt: d.querySelectorAll('img:not([alt])').length }
    }, html)
    const breadcrumbCheck = await page.evaluate(html => {
      const d = new DOMParser().parseFromString(html, 'text/html')
      const navs = [...d.querySelectorAll('nav[aria-label="Хлебные крошки"]')]
      return { landmarks: navs.length, labels: navs[0] ? [...navs[0].querySelectorAll('a, [aria-current="page"]')].map(el => el.textContent.trim()) : [] }
    }, html)
    if (phase === 'after') {
      assert(breadcrumbCheck.landmarks <= 1, 'Duplicate breadcrumb landmark: ' + path)
      const structured = parsed.jsonLd.flatMap(value => value['@graph'] || []).find(value => value['@type'] === 'BreadcrumbList')
      assert.deepEqual(structured?.itemListElement.map(item => item.name) || [], breadcrumbCheck.labels, 'Visible/JSON-LD breadcrumb mismatch: ' + path)
    }
    parsed.breadcrumbs = breadcrumbCheck
    const ogImagePath = parsed.og['og:image'] ? new URL(parsed.og['og:image']).pathname : null
    const ogImageResponse = ogImagePath ? await fetch(base + ogImagePath, { method: 'HEAD' }) : null
    seo.push({ path, status: response.status, headers: Object.fromEntries(response.headers), ...parsed, titleLength: parsed.title.length, descriptionLength: parsed.description.length, ogImageStatus: ogImageResponse?.status })
    for (const link of parsed.links) if (link.href?.startsWith('/')) links.set(link.href, true)
    const requests = [], resources = []
    const onRequest = request => requests.push(new URL(request.url()).pathname)
    const onResponse = async response => { const s = await response.request().sizes().catch(()=>null); resources.push({path:new URL(response.url()).pathname,status:response.status(),bytes:s?.responseBodySize ?? null}) }
    page.on('request', onRequest); page.on('response', onResponse)
    await page.goto(base + path, { waitUntil: 'networkidle' })
    await delay(100)
    page.off('request', onRequest); page.off('response', onResponse)
    network.push({ path, requests: requests.length, resources, transferBytes: resources.reduce((n,r)=>n+(r.bytes||0),0), navigation: await page.evaluate(()=>performance.getEntriesByType('navigation').map(n=>({ttfb:n.responseStart-n.requestStart,domContentLoaded:n.domContentLoadedEventEnd,duration:n.duration}))), images: await page.locator('img').evaluateAll(images=>images.map(img=>({src:new URL(img.currentSrc || img.src, location.href).pathname,width:img.naturalWidth,height:img.naturalHeight,renderedWidth:Math.round(img.getBoundingClientRect().width),loading:img.loading,alt:img.alt}))) })
  }
  const linkChecks = []
  for (const href of links.keys()) {
    const url = new URL(href, base)
    if (url.pathname.startsWith('/api/')) continue
    const r = await fetch(url, { redirect: 'manual' })
    const known = seo.find(row=>row.path===url.pathname)
    linkChecks.push({href,status:r.status,location:r.headers.get('location'),anchorExists:url.hash && known ? known.ids.includes(decodeURIComponent(url.hash.slice(1))) : null})
    await r.body?.cancel()
  }
  const cases = []
  for (const path of ['/missing-audit-page','/portfolio/missing-audit-project','/services/missing','/portfolio/emilia/nested','/portfolio/','/Portfolio','/portfolio?utm_source=audit','/index.html','/admin','/admin/login','/api/admin/v1/leads','/api/v1/consent','/api/health/ready','/emilia/','/muztorgpro/','/togreece/','/alpek/index.html','/alpek/catalogue.html','/alpek/contacts.html','/alpek/photogallery.html','/pod/','/dogs/']) {
    const r = await fetch(base+path,{redirect:'manual'}); cases.push({path,status:r.status,headers:Object.fromEntries(r.headers)}); await r.body?.cancel()
  }
  await save('seo', { base, pages: seo, duplicateTitles: seo.filter((row,i)=>seo.findIndex(other=>other.title===row.title)!==i).map(r=>r.path), duplicateDescriptions:seo.filter((row,i)=>seo.findIndex(other=>other.description===row.description)!==i).map(r=>r.path), links: linkChecks, cases, robots: await (await fetch(base+'/robots.txt')).text(), sitemap: await (await fetch(base+'/sitemap.xml')).text() })
  await save('network', { pages: network, externalHosts: hosts, errors })
  await browser.close(); browser = undefined
  // Two runs for every route and profile, sequential, on the same production build.
  chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless','--no-sandbox'] })
  const summary = []
  for (const path of ['/', '/services/websites', '/portfolio', '/portfolio/emilia', '/contacts']) for (const profile of ['mobile','desktop']) for (let run=1;run<=2;run++) {
    const options = { port: chrome.port, logLevel: 'error', output: ['html','json'] }
    const config = profile === 'desktop' ? { extends: 'lighthouse:default', settings: { formFactor:'desktop',screenEmulation:{mobile:false,width:1350,height:940,deviceScaleFactor:1,disabled:false},throttling:{rttMs:40,throughputKbps:10240,cpuSlowdownMultiplier:1,requestLatencyMs:0,downloadThroughputKbps:0,uploadThroughputKbps:0} } } : undefined
    const result = await lighthouse(base+path, options, config)
    const name = `${path==='/'?'home':path.slice(1).replaceAll('/','-')}-${profile}-${run}`
    await writeFile(`${dir}/lighthouse-${name}.html`,result.report[0]); await writeFile(`${dir}/lighthouse-${name}.json`,result.report[1])
    summary.push({path,profile,run,version:result.lhr.lighthouseVersion,userAgent:result.lhr.environment.hostUserAgent,settings:result.lhr.configSettings,scores:Object.fromEntries(Object.entries(result.lhr.categories).map(([key,v])=>[key,Math.round(v.score*100)])),metrics:Object.fromEntries(['first-contentful-paint','largest-contentful-paint','cumulative-layout-shift','total-blocking-time','speed-index','server-response-time'].map(key=>[key,result.lhr.audits[key]?.numericValue])),warnings:result.lhr.runWarnings,failed: Object.entries(result.lhr.audits).filter(([,v])=>v.score!==null&&v.score<1).map(([id,v])=>({id,score:v.score,title:v.title,displayValue:v.displayValue}))})
    await save('lighthouse-summary',summary)
    console.log(JSON.stringify({phase,name,scores:summary.at(-1).scores}))
  }
} finally {
  await browser?.close(); await chrome?.kill()
  const ended = child.exitCode === null ? new Promise(resolve=>child.once('exit',resolve)) : Promise.resolve()
  child.kill(); await ended; log.end()
}
