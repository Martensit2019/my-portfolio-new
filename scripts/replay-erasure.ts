import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { and, eq } from 'drizzle-orm'
import { runCli, databaseIdentity } from './backend/cli'
import { auditLogs, leads, privacyRequests } from '../server/db/schema'

await runCli(async ({ db }, config) => {
  const file = process.env.ERASURE_LEDGER_PATH
  if (!file) throw new Error('Укажите ERASURE_LEDGER_PATH: актуальный реестр уничтожения с основного сервера, сохранённый после последнего уничтожения.')
  const ledger = z.object({ leadIds: z.array(z.uuid()).max(100000) }).strict().parse(JSON.parse(await readFile(file, 'utf8')))
  const identity = databaseIdentity(process.env.MIGRATION_DATABASE_URL || config.DATABASE_URL)
  const apply = process.argv.includes('--apply')
  if (apply && process.env.MAINTENANCE_DATABASE_CONFIRM !== identity.name) throw new Error('Подтвердите целевую базу через MAINTENANCE_DATABASE_CONFIRM.')
  if (apply) await db.transaction(async tx => {
    for (const id of ledger.leadIds) {
      await tx.update(privacyRequests).set({ identityVerification: 'Реквизиты удалены при повторном применении реестра уничтожения.', basisReview: 'Данные уничтожены.', status: 'completed', completedAt: new Date() }).where(eq(privacyRequests.leadId, id))
      await tx.delete(leads).where(eq(leads.id, id))
      // После restore реестр должен пережить и следующую выгрузку/восстановление.
      const [existing] = await tx.select({ id: auditLogs.id }).from(auditLogs).where(and(eq(auditLogs.action, 'privacy_destroyed'), eq(auditLogs.targetId, id))).limit(1)
      if (!existing) await tx.insert(auditLogs).values({ action: 'privacy_destroyed', targetId: id })
    }
  })
  process.stdout.write(JSON.stringify({ dryRun: !apply, ledgerEntries: ledger.leadIds.length }) + '\n')
}, true)
