import { readFile } from 'node:fs/promises'
import { runCli, databaseIdentity } from './backend/cli'
await runCli(async ({ pool }, config) => {
  const identity = databaseIdentity(process.env.MIGRATION_DATABASE_URL || config.DATABASE_URL)
  if (config.APP_ENV !== 'development' || identity.name !== 'portfolio_dev' || !['127.0.0.1','localhost'].includes(identity.host)) throw new Error('Эта команда предназначена только для локальной portfolio_dev.')
  const script = await readFile('scripts/sql/app-permissions.sql', 'utf8')
  const query = script.split(/\r?\n/).filter(line => !line.trimStart().startsWith('\\')).join('\n')
  await pool.query(query)
  process.stdout.write('Минимальные права portfolio_app применены.\n')
}, true)
