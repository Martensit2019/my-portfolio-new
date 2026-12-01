import { writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { eq } from 'drizzle-orm'
import { runCli } from './backend/cli'
import { auditLogs } from '../server/db/schema'
import { encryptBackupFile } from './backend/encryption'
await runCli(async ({ db }, config) => {
  if (config.APP_ENV === 'production' && !process.env.BACKUP_AGE_RECIPIENT) throw new Error('Production-реестр требует BACKUP_AGE_RECIPIENT и защищённый каталог.')
  const target = resolve(process.env.ERASURE_LEDGER_PATH || '.data/latest-erasure-ledger.json')
  await mkdir(dirname(target), { recursive: true, mode: 0o700 })
  const rows = await db.select({ leadId: auditLogs.targetId }).from(auditLogs).where(eq(auditLogs.action, 'privacy_destroyed'))
  await writeFile(target, JSON.stringify({ leadIds: rows.map(row => row.leadId).filter(Boolean) }), { mode: 0o600 })
  await encryptBackupFile(target, config.APP_ENV === 'production')
  process.stdout.write('Реестр уничтожения обновлён. Храните его отдельно от старых резервных копий.\n')
})
