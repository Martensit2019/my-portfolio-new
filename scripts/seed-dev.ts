import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { runCli, databaseIdentity } from './backend/cli'
import { activeConsent } from '../server/services/consents'
import { submitLead } from '../server/services/leads'
import { leads, leadEvents, leadNotes, users } from '../server/db/schema'
import { publicLeadSchema, QUIZ_VERSION, publicForms } from '../shared/schemas/leads'
import { getQuizQuestions, quizEntry } from '../shared/quiz'

await runCli(async ({ db }, config) => {
  const identity = databaseIdentity(config.DATABASE_URL)
  if (config.APP_ENV === 'production' || !['portfolio_dev','portfolio_test'].includes(identity.name) || !config.ALLOW_LOCAL_TEST_LEADS || config.DATA_HMAC_SECRET.length < 32) throw new Error('Seed разрешён только для portfolio_dev / portfolio_test в локальном режиме.')
  const consent = await activeConsent(db)
  const sources = Object.keys(publicForms) as (keyof typeof publicForms)[]
  for (let i = 0; i < sources.length; i++) {
    const answers = [quizEntry.options[0]!]
    while (answers.length < 5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
    const formId = sources[i]!
    const name = `Синтетический пример ${i + 1}`
    const result = await submitLead(db, publicLeadSchema.parse({ formId, name, method: 'email', contact: `sample-${randomUUID()}@example.test`, projectType: 'Сайт под ключ', message: 'Синтетические данные для локальной проверки. Не обращаться к реальному человеку.', pagePath: '/contacts', consent: { accepted: true, version: consent.version }, quiz: formId === 'quiz-main' ? { version: QUIZ_VERSION, answers } : undefined }), randomUUID(), { ...config, TELEGRAM_NOTIFICATION_MODE: 'mock' })
    const [lead] = await db.select().from(leads).where(eq(leads.id, result.leadId))
    if (lead) {
      const status = (['new','viewed','in_discussion','accepted','archived'] as const)[i]!
      await db.update(leads).set({ status, priority: i === 0 ? 'urgent' : i === 2 ? 'high' : 'normal', archivedAt: status === 'archived' ? new Date() : null }).where(eq(leads.id, lead.id))
      await db.insert(leadEvents).values({ leadId: lead.id, eventType: 'seed_status', changes: { statusTo: status } })
      const [admin] = await db.select({ id: users.id }).from(users).limit(1)
      if (admin) await db.insert(leadNotes).values({ leadId: lead.id, authorId: admin.id, content: 'Синтетическая внутренняя заметка.' })
    }
  }
  process.stdout.write('Добавлены синтетические заявки. Существующие записи не очищались. Реальные уведомления не отправлялись.\n')
})
