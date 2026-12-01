import assert from 'node:assert/strict'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import http from 'node:http'
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3001'
const report = { headers: [], api: [], clientSecrets: 'not checked' }
const outputDirectory = process.env.BUILD_OUTPUT_DIRECTORY || '.output'
const response = await fetch(base)
const html = await response.text()
for (const name of ['x-content-type-options', 'content-security-policy', 'referrer-policy', 'permissions-policy', 'x-frame-options']) {
  assert.ok(response.headers.get(name), name)
  report.headers.push(name)
}
function virtualHost(path) {
  return new Promise((resolve, reject) => {
    const request = http.get(base + path, { headers: { Host: 'preview.invalid', 'X-Forwarded-Proto': 'https' } }, response => {
      let body = ''
      response.on('data', chunk => { body += chunk })
      response.on('end', () => resolve({ headers: response.headers, body }))
    })
    request.on('error', reject)
  })
}
const preview = await virtualHost('/')
assert.equal(preview.headers['x-robots-tag'], 'noindex, nofollow')
assert.match(preview.body, /name="robots" content="noindex, nofollow"/)
const previewRobots = await virtualHost('/robots.txt')
assert.ok(!previewRobots.body.includes('Sitemap:'))
const checks = [
  { origin: base, body: {}, status: 503 },
  { origin: 'https://preview.invalid', body: {}, status: 503 },
  { origin: 'https://attacker.invalid', body: {}, status: 503 },
  { origin: base, body: { website: 'spam' }, status: 503 },
  { origin: base, body: { message: 'x'.repeat(20000) }, status: 503 },
]
for (const [index, check] of checks.entries()) {
  const result = await fetch(base + '/api/v1/leads', { method: 'POST', headers: { Origin: check.origin, 'Content-Type': 'application/json', 'X-Real-IP': `security-test-${index}` }, body: JSON.stringify(check.body) })
  assert.equal(result.status, check.status, check.origin)
  report.api.push({ origin: check.origin, status: result.status })
}
for (const privateName of ['telegramBotToken', 'telegramChatId', 'rateLimitSecret', 'formAllowedOrigins']) assert.ok(!html.includes(privateName), `${privateName} in rendered client config`)
const secrets = ['NUXT_SESSION_PASSWORD', 'DATA_HMAC_SECRET', 'TELEGRAM_BOT_TOKEN', 'DATABASE_URL', 'MIGRATION_DATABASE_URL'].map(key => process.env[key]).filter(value => value && value.length >= 16)
for (const secret of secrets) assert.ok(!html.includes(secret), 'Private configured value leaked to SSR')
for (const path of ['/admin', '/admin/login', '/api/admin/v1/leads']) {
  const response = await fetch(base + path)
  assert.match(response.headers.get('cache-control') || '', /no-store/)
  assert.match(response.headers.get('x-robots-tag') || '', /noindex/)
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  if (path.startsWith('/api/')) assert.equal(response.status, 401)
}
// Nuxt page matching also accepts mixed case: it must retain the private policy.
for (const path of ['/ADMIN', '/Admin/login', '/api/Admin/v1/leads', '/API/admin/v1/leads']) {
  const response = await fetch(base + path, { redirect: 'manual' })
  assert.match(response.headers.get('cache-control') || '', /no-store/)
  assert.match(response.headers.get('x-robots-tag') || '', /noindex/)
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  assert.equal(response.status, path.toLowerCase().startsWith('/api/') ? 401 : 301)
  if (!path.toLowerCase().startsWith('/api/')) assert.equal(response.headers.get('location'), path.toLowerCase())
  await response.body?.cancel()
}
let scanned = 0
for (const file of await readdir(outputDirectory + '/public/_nuxt')) {
  if (!file.endsWith('.js')) continue
  const content = await readFile(outputDirectory + '/public/_nuxt/' + file, 'utf8')
  assert.ok(!content.includes('api.telegram.org/bot'), 'Telegram API transport leaked to client')
  assert.ok(!content.includes('telegramBotToken'), 'Private token field leaked to client')
  for (const secret of secrets) assert.ok(!content.includes(secret), 'Private configured value leaked to client bundle')
  scanned++
}
report.clientSecrets = `checked ${scanned} JavaScript bundles and HTML runtime config`
await writeFile('test-results/security-report.json', JSON.stringify(report, null, 2))
console.log('Security: collection disabled, unauthorized admin API, no-store/noindex/DENY, public headers and client-secret scan passed. Active validation/rate-limit checks use backend unit/integration tests.')
