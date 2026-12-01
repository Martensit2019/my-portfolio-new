import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { sql } from 'drizzle-orm'
import { createDatabase } from '../server/db'
import { backendConfig } from '../server/config'
import { operator } from '../shared/legal'
const config = backendConfig()
assert.equal(config.TELEGRAM_NOTIFICATION_MODE, 'mock')
assert.equal(config.OPERATOR_READINESS_CONFIRMED, false)
assert.equal(config.DATA_RESIDENCY_CONFIRMED, false)
assert.equal(operator.isTest, true); assert.equal(operator.reviewed, false)
const paths = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8', windowsHide: true })
assert.equal(paths.status, 0)
const secretKeys = ['NUXT_SESSION_PASSWORD', 'DATA_HMAC_SECRET', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_ADMIN_CHAT_ID', 'DATABASE_URL', 'MIGRATION_DATABASE_URL', 'TEST_DATABASE_URL']
const secrets = secretKeys.map(key => process.env[key]).filter((value): value is string => !!value && value.length >= 8)
for (const key of ['DATABASE_URL', 'MIGRATION_DATABASE_URL', 'TEST_DATABASE_URL']) if (process.env[key]) {
  const password = decodeURIComponent(new URL(process.env[key]!).password)
  if (password.length >= 8) secrets.push(password)
}
let scanned = 0
for (const path of paths.stdout.split('\0').filter(Boolean)) {
  if (!/\.(vue|ts|js|mjs|json|md|yml|yaml|sql|ps1|txt|css|html|example|toml|conf|sh)$|Dockerfile$/i.test(path)) continue
  const content = await readFile(path, 'utf8')
  assert(!secrets.some(secret => content.includes(secret)), 'Секрет найден в неигнорируемом файле; содержимое скрыто')
  scanned++
}
async function checkOutput(directory: string) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    assert(!['docs', '.data', 'legal', 'test-results'].includes(item.name), 'Внутренний каталог в публичной сборке')
    const path = directory + '/' + item.name
    if (item.isDirectory()) await checkOutput(path)
    else {
      assert(!/LEGAL_PD_AUDIT_REPORT|OPERATOR_ACTIONS|destruction-evidence|\.env/.test(item.name))
      if (/\.(js|json|html|txt|md)$/.test(item.name)) {
        const content = await readFile(path, 'utf8')
        assert(!secrets.some(secret => content.includes(secret)), 'Секрет в публичной сборке; содержимое скрыто')
      }
    }
  }
}
await checkOutput('.output/public')
const connection = createDatabase(config.DATABASE_URL)
try {
  const identity = await connection.db.execute(sql`select current_database() as name,current_user as role`)
  assert.equal(identity.rows[0]?.name, 'portfolio_dev'); assert.equal(identity.rows[0]?.role, 'portfolio_app')
  const queue = await connection.db.execute(sql`select status,count(*)::int as count from notification_outbox group by status`)
  assert.equal(queue.rows.filter(row => ['pending', 'processing'].includes(String(row.status))).reduce((n, row) => n + Number(row.count), 0), 0)
  const logging = await connection.db.execute(sql`select name,setting from pg_settings where name in ('log_statement','log_min_error_statement','log_parameter_max_length','log_parameter_max_length_on_error','logging_collector','log_destination','listen_addresses') order by name`)
  for (const path of ['/', '/admin/login', '/api/health']) assert.equal((await fetch('http://127.0.0.1:3000' + path)).status, 200)
  assert.equal((await fetch('http://127.0.0.1:3000/api/admin/v1/leads')).status, 401)
  const state = { date: '2026-11-30', productionReadiness: false, telegramMode: 'mock', sourceFilesScanned: scanned, secretLeaks: 0, privatePublicArtifacts: 0, databaseIdentityVerified: true, queue: queue.rows, postgresLogging: logging.rows, mainDevelopmentAvailable: true }
  await writeFile('.data/legal-pd-qa/final-state.json', JSON.stringify(state, null, 2))
  console.log(JSON.stringify(state))
} finally { await connection.pool.end() }
