import { operator } from '../shared/legal'
import { publishConsent } from '../server/services/consents'
import { runCli } from './backend/cli'
await runCli(async ({ db }, config) => {
  if (config.APP_ENV === 'production' && (operator.isTest || !operator.reviewed || !operator.address)) throw new Error('Production-документ не готов. Заполните shared/legal.ts и выполните юридическую проверку.')
  await publishConsent(db, config.LEAD_RETENTION_DAYS)
  process.stdout.write('Версия согласия опубликована. Старые снимки сохранены.\n')
}, true)
