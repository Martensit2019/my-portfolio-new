import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { auditLogs } from '../server/db/schema'
import { runCli } from './backend/cli'
import { privateDirectory } from './backend/backup-tools'
import { encryptBackupFile } from './backend/encryption'
import { destructionEvidence } from './backend/destruction-evidence'

await runCli(async ({ db }, config) => {
  const target = z.uuid().safeParse(process.argv[2])
  if (!target.success || process.argv.length !== 3) throw new Error('Укажите один UUID уничтоженной заявки; не передавайте ФИО или контакты в аргументах.')
  if (config.APP_ENV === 'production' && !process.env.BACKUP_AGE_RECIPIENT) throw new Error('Production-выгрузка требует отдельного защищённого хранилища и age-шифрования.')
  const [row] = await db.select().from(auditLogs).where(and(eq(auditLogs.action, 'privacy_destroyed'), eq(auditLogs.targetId, target.data))).limit(1)
  if (!row) throw new Error('Подтверждённое событие уничтожения не найдено. Выгрузка не создана.')
  const directory = await privateDirectory(resolve('.data/destruction-evidence'))
  const file = resolve(directory, randomUUID() + '.json')
  await writeFile(file, JSON.stringify(destructionEvidence(row), null, 2), { mode: 0o600, flag: 'wx' })
  await encryptBackupFile(file, config.APP_ENV === 'production')
  process.stdout.write('Черновик выгрузки создан в закрытом .data/destruction-evidence. Требуются дополнение, проверка акта и подпись оператора.\n')
})
