import { runCli, databaseIdentity } from './backend/cli'
import { maintenance } from '../server/services/privacy'
await runCli(async ({ db }, config) => {
  const identity = databaseIdentity(process.env.MIGRATION_DATABASE_URL || config.DATABASE_URL)
  const apply = process.argv.includes('--apply')
  if (apply && process.env.MAINTENANCE_DATABASE_CONFIRM !== identity.name) throw new Error('Для изменения данных задайте MAINTENANCE_DATABASE_CONFIRM равным имени базы. Без --apply выполняется dry-run.')
  process.stdout.write(JSON.stringify(await maintenance(db, config, apply)) + '\n')
}, true)
