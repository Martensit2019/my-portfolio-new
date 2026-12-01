import pg from 'pg'
import { mkdir, writeFile } from 'node:fs/promises'
import { databaseIdentity, assertTestDatabase } from './backend/cli'
import { readLocalEnv, updateEnvText, writeLocalEnv } from './backend/local-env'

const enableLocal = process.argv.includes('--enable-local')
const requiredTables = ['users','sessions','leads','lead_events','lead_notes','consent_versions','consents','privacy_requests','audit_logs','idempotency_keys','notification_outbox','notification_settings','rate_limits']

const expected = [
  { key: 'DATABASE_URL', database: 'portfolio_dev', role: 'portfolio_app' },
  { key: 'MIGRATION_DATABASE_URL', database: 'portfolio_dev', role: 'portfolio_migrator' },
  { key: 'TEST_DATABASE_URL', database: 'portfolio_test', role: 'portfolio_test_runner' },
]
try {
  const report = []
  for (const entry of expected) {
    const url = process.env[entry.key]
    if (!url) throw new Error(`Не настроена ${entry.key}. Выполните npm run db:setup:local в своём терминале.`)
    const identity = databaseIdentity(url)
    if (!['127.0.0.1','localhost'].includes(identity.host) || identity.name !== entry.database) throw new Error('Диагностика разрешена только для выделенных локальных баз.')
    if (entry.key === 'TEST_DATABASE_URL') assertTestDatabase(url)
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 })
    try {
      await client.connect()
      const { rows: [actual] } = await client.query(`SELECT current_user AS role, current_database() AS database, current_setting('server_version') AS version`)
      if (actual.role !== entry.role || actual.database !== entry.database) throw new Error('Не совпадают фактические роль/база с ожидаемыми.')
      const { rows: [flags] } = await client.query('SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname=current_user')
      if (Object.values(flags).some(Boolean)) throw new Error('Выделенная роль имеет лишние административные привилегии.')
      const { rows: tables } = await client.query(`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)
      if (enableLocal && requiredTables.some(name => !tables.some(table => table.tablename === name))) throw new Error('Подключение успешно, но миграции ещё не применены ко всем проектным базам. Приём не включён.')
      const { rows: indexes } = await client.query(`SELECT indexname FROM pg_indexes WHERE schemaname='public' ORDER BY indexname`)
      const { rows: [constraints] } = await client.query(`SELECT count(*)::int AS foreign_keys FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public' AND c.contype='f'`)
      let permissions = null
      if (entry.role === 'portfolio_app' && tables.some(table => table.tablename === 'leads')) {
        const { rows: [rights] } = await client.query(`SELECT has_schema_privilege(current_user,'public','CREATE') AS schema_create,
          has_table_privilege(current_user,'audit_logs','UPDATE,DELETE,TRUNCATE') AS audit_mutation,
          has_table_privilege(current_user,'lead_events','UPDATE,DELETE,TRUNCATE') AS history_mutation,
          has_table_privilege(current_user,'consent_versions','INSERT,UPDATE,DELETE,TRUNCATE') AS consent_mutation,
          has_table_privilege(current_user,'users','INSERT,DELETE,TRUNCATE') AS user_mutation,
          has_database_privilege(current_user,'portfolio_test','CONNECT') AS test_connect,
          has_sequence_privilege(current_user,'lead_number_seq','USAGE') AS number_sequence`)
        if (rights.schema_create || rights.audit_mutation || rights.history_mutation || rights.consent_mutation || rights.user_mutation || rights.test_connect || !rights.number_sequence) throw new Error('Минимальные права приложения не соблюдены. Выполните npm run db:permissions.')
        permissions = rights
      }
      if (entry.role === 'portfolio_test_runner') {
        const { rows: [cross] } = await client.query(`SELECT has_database_privilege(current_user,'portfolio_dev','CONNECT') AS dev_connect`)
        if (cross.dev_connect) throw new Error('Тестовая роль имеет CONNECT к development. Проверьте изоляцию.')
      }
      report.push({ ...actual, tables: tables.map(row => row.tablename), indexes: indexes.length, foreignKeys: constraints.foreign_keys, permissions })
    } finally { await client.end().catch(() => {}) }
  }
  await mkdir('.data', { recursive: true })
  await writeFile('.data/local-postgres-diagnostics.json', JSON.stringify(report, null, 2))
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  if (enableLocal) {
    const { content, values } = await readLocalEnv()
    if (values.APP_ENV !== 'development' || (values.DATA_HMAC_SECRET || '').length < 32 || (values.NUXT_SESSION_PASSWORD || '').length < 32) throw new Error('Локальное окружение или секреты не готовы. Приём не включён.')
    await writeLocalEnv(updateEnvText(content, { LEAD_COLLECTION_ENABLED: 'true', ALLOW_LOCAL_TEST_LEADS: 'true', TELEGRAM_NOTIFICATION_MODE: 'mock', OPERATOR_READINESS_CONFIRMED: 'false', DATA_RESIDENCY_CONFIRMED: 'false' }))
    process.stdout.write('Проверки пройдены. Включён только локальный development-приём; Telegram mock, production readiness false.\n')
  }
} catch (error) {
  const message = error instanceof Error && !('code' in error) ? error.message : 'Подключение или диагностика PostgreSQL не выполнены. Credentials и SQL скрыты.'
  process.stderr.write(message + '\n'); process.exitCode = 1
}
