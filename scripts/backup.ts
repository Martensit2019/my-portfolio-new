import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { stat, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { runCli } from './backend/cli'
import { auditLogs } from '../server/db/schema'
import { encryptBackupFile } from './backend/encryption'
import { privateDirectory } from './backend/backup-tools'

const backupUrl = process.env.BACKUP_DATABASE_URL || process.env.MIGRATION_DATABASE_URL
// CLI backup не расширяет права HTTP-роли. Локально допустим владелец схемы,
// в production нужен отдельный read-only backup account.
if (backupUrl) process.env.MIGRATION_DATABASE_URL = backupUrl
await runCli(async ({ db }, config) => {
  if (!backupUrl) throw new Error('Для backup задайте BACKUP_DATABASE_URL или локальный MIGRATION_DATABASE_URL; права HTTP-роли не расширяются.')
  if (config.APP_ENV === 'production' && !process.env.BACKUP_DATABASE_URL) throw new Error('Production backup требует отдельный BACKUP_DATABASE_URL.')
  if (config.APP_ENV === 'production' && !process.env.BACKUP_AGE_RECIPIENT) throw new Error('Production backup требует BACKUP_AGE_RECIPIENT. Незашифрованная копия не создавалась.')
  const directory = resolve(process.env.BACKUP_DIRECTORY || '.data/backups')
  await privateDirectory(directory)
  const filename = join(directory, `portfolio-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}.dump`)
  const tool = process.env.PG_DUMP_PATH || 'pg_dump'
  const url = new URL(backupUrl)
  await new Promise<void>((ok, fail) => {
    // Пароль и URL не передаются аргументами процесса и не выводятся.
    const snapshot = process.env.BACKUP_SNAPSHOT
    if (snapshot && !/^[A-Fa-f0-9-]+$/.test(snapshot)) throw new Error('Некорректный snapshot ID.')
    const child = spawn(tool, ['--format=custom', '--no-owner', '--no-acl', ...(snapshot ? ['--snapshot', snapshot] : []), '--file', filename], { env: { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGDATABASE: decodeURIComponent(url.pathname.slice(1)), PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGSSLMODE: url.searchParams.get('sslmode') || 'prefer' }, stdio: 'ignore', windowsHide: true })
    child.on('error', () => fail(new Error('Не удалось запустить pg_dump. Проверьте PG_DUMP_PATH.')))
    child.on('exit', code => code === 0 ? ok() : fail(new Error('pg_dump завершился с ошибкой.')))
  })
  if ((await stat(filename)).size < 1) throw new Error('Получен пустой backup.')
  const stored = await encryptBackupFile(filename, config.APP_ENV === 'production')
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(stored)) hash.update(chunk)
  await writeFile(stored + '.sha256', hash.digest('hex'), { mode: 0o600 })
  const ledger = await db.select({ leadId: auditLogs.targetId }).from(auditLogs).where(eq(auditLogs.action, 'privacy_destroyed'))
  const ledgerPath = join(directory, `erasure-ledger-${randomUUID()}.json`)
  await writeFile(ledgerPath, JSON.stringify({ leadIds: ledger.map(row => row.leadId).filter(Boolean) }), { mode: 0o600 })
  await encryptBackupFile(ledgerPath, config.APP_ENV === 'production')
  process.stdout.write('Резервная копия, SHA-256 и актуальный реестр уничтожения записаны в закрытый каталог. Проверьте ACL и восстановление.\n')
}, true)
