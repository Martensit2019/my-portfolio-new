import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { runCli, assertTestDatabase } from './backend/cli'
import { publishConsent } from '../server/services/consents'

const testTarget = process.argv.includes('--test')
if (testTarget) {
  try {
    if (!process.env.TEST_DATABASE_URL) throw new Error('Не настроена TEST_DATABASE_URL. Миграции test-базы не запускались.')
    assertTestDatabase(process.env.TEST_DATABASE_URL)
    process.env.MIGRATION_DATABASE_URL = process.env.TEST_DATABASE_URL
    process.env.APP_ENV = 'test'
  } catch (error) { process.stderr.write((error as Error).message + '\n'); process.exit(1) }
}
await runCli(async ({ db, pool }, config) => {
  const client = await pool.connect()
  try {
    await client.query('select pg_advisory_lock(79342610)')
    await migrate(db, { migrationsFolder: './drizzle' })
    if (config.APP_ENV !== 'production') await publishConsent(db, config.LEAD_RETENTION_DAYS)
    process.stdout.write(testTarget ? 'Миграции test-базы применены.\n' : 'Миграции применены.\n')
  } finally { await client.query('select pg_advisory_unlock(79342610)'); client.release() }
}, true)
