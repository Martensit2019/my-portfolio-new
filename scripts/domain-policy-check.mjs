import { spawn } from 'node:child_process'
import http from 'node:http'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  windowsHide: true,
  env: { ...process.env, NITRO_HOST: '127.0.0.1', NITRO_PORT: '3002', VERCEL: '0', NUXT_PUBLIC_SITE_URL: 'https://www.andreyspichak.ru', NUXT_PUBLIC_SITE_INDEXABLE: 'true', NUXT_PUBLIC_METRIKA_ID: '', NUXT_TELEGRAM_BOT_TOKEN: '', NUXT_TELEGRAM_CHAT_ID: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
const results = []
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Policy preview did not start')), 15000)
    server.stdout.on('data', data => { if (String(data).includes('Listening')) { clearTimeout(timeout); resolve() } })
    server.once('error', reject)
    server.once('exit', code => { if (code) reject(new Error('Policy preview exited: ' + code)) })
  })
  async function request(host, proto, path = '/') {
    return new Promise((resolve, reject) => {
      const req = http.get('http://127.0.0.1:3002' + path, { headers: { Host: host, 'X-Forwarded-Proto': proto } }, response => {
        let body = ''
        response.on('data', chunk => { body += chunk })
        response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }))
      })
      req.on('error', reject)
    })
  }
  const main = await request('www.andreyspichak.ru', 'https')
  assert.equal(main.status, 200)
  assert.equal(main.headers['x-robots-tag'], undefined)
  assert.match(main.body, /name="robots" content="index, follow"/)
  results.push('HTTPS primary host: indexable when explicitly enabled')
  for (const [host, proto] of [['andreyspichak.ru', 'https'], ['www.andreyspichak.ru', 'http']]) {
    const result = await request(host, proto, '/portfolio/rpabot?test=1')
    assert.equal(result.status, 301)
    assert.equal(result.headers.location, 'https://www.andreyspichak.ru/portfolio/rpabot?test=1')
  }
  results.push('HTTP and non-www variants: 301 preserves path and query')
  const preview = await request('my-portfolio-gp4e.vercel.app', 'https')
  assert.equal(preview.status, 200)
  assert.equal(preview.headers['x-robots-tag'], 'noindex, nofollow')
  assert.match(preview.body, /rel="canonical" href="https:\/\/www.andreyspichak.ru\/"/)
  results.push('Preview host: noindex and primary-domain canonical')
  await writeFile('test-results/domain-policy-report.json', JSON.stringify({ results, dnsChanged: false, publicRequests: false }, null, 2))
  console.log(results.join('\n'))
} finally { server.kill() }
