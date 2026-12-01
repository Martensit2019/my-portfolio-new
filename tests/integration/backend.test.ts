import { createHmac, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readdir, readFile, unlink } from 'node:fs/promises'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, eq, gte, inArray, sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { createDatabase } from '../../server/db'
import { backendConfig } from '../../server/config'
import { auditLogs, consents, consentVersions, idempotencyKeys, leadEvents, leadNotes, leads, notificationOutbox, privacyRequests, rateLimits, sessions, users } from '../../server/db/schema'
import { activeConsent, publishConsent } from '../../server/services/consents'
import { submitLead } from '../../server/services/leads'
import { processNotification } from '../../server/services/notifications'
import { TelegramNotificationService } from '../../server/services/telegram'
import { authenticate, loginAdmin, logoutAdmin } from '../../server/services/auth'
import { hashAdminPassword } from '../../server/services/passwords'
import { checkRateLimit } from '../../server/services/rate-limits'
import { changeLead, leadDetail, saveNote, searchLeads, dashboard } from '../../server/services/admin-leads'
import { performPrivacyAction, registerPrivacyRequest, privacyOverview } from '../../server/services/privacy'
import { assertTestDatabase } from '../../scripts/backend/cli'
import { publicLeadSchema, QUIZ_VERSION } from '../../shared/schemas/leads'
import { searchSchema } from '../../shared/schemas/admin'
import { getQuizQuestions, quizEntry } from '../../shared/quiz'

const enabled = !!process.env.TEST_DATABASE_URL
describe.skipIf(!enabled)('Настоящий PostgreSQL: транзакции, очередь, админка и ПД', () => {
  let connection: ReturnType<typeof createDatabase>
  let version = ''; let adminId = ''
  const createdIds: string[] = []; const started = new Date()
  const config = backendConfig({ APP_ENV: 'test', DATA_HMAC_SECRET: 'integration-secret-'.repeat(3), TELEGRAM_NOTIFICATION_MODE: 'mock' })
  function payload(extra: Record<string, unknown> = {}) { return publicLeadSchema.parse({ formId: 'contact-main', name: 'Синтетический пример', method: 'email', contact: `${randomUUID()}@example.test`, projectType: 'Сайт под ключ', pagePath: '/contacts', message: '<script>synthetic</script>', consent: { accepted: true, version }, ...extra }) }
  async function create(extra: Record<string, unknown> = {}) { const input = payload(extra); const result = await submitLead(connection.db, input, randomUUID(), config); createdIds.push(result.leadId); return result.leadId }
  beforeAll(async () => {
    assertTestDatabase(process.env.TEST_DATABASE_URL!)
    connection = createDatabase(process.env.TEST_DATABASE_URL!)
    await migrate(connection.db, { migrationsFolder: './drizzle' })
    await publishConsent(connection.db, config.LEAD_RETENTION_DAYS)
    version = (await activeConsent(connection.db)).version
    const [user] = await connection.db.insert(users).values({ login: 'integration-' + randomUUID(), passwordHash: await hashAdminPassword('Synthetic-Admin-Password-42') }).returning({ id: users.id })
    adminId = user!.id
  }, 30000)
  afterAll(async () => {
    if (!connection) return
    if (createdIds.length) await connection.db.delete(leads).where(inArray(leads.id, createdIds))
    await connection.db.delete(notificationOutbox).where(gte(notificationOutbox.createdAt, started))
    if (adminId) {
      await connection.db.delete(privacyRequests).where(eq(privacyRequests.actorId, adminId))
      // Отдельная тестовая роль владеет тестовой схемой. Production-права здесь не ослабляются.
      await connection.db.delete(auditLogs).where(eq(auditLogs.actorId, adminId))
      await connection.db.delete(users).where(eq(users.id, adminId))
    }
    await connection.pool.end()
  })
  it('создаёт заявку, согласие, событие и задачу одной транзакцией', async () => {
    const id = await create()
    expect(await connection.db.select().from(consents).where(eq(consents.leadId, id))).toHaveLength(1)
    expect(await connection.db.select().from(leadEvents).where(eq(leadEvents.leadId, id))).toHaveLength(1)
    const [row] = await connection.db.select().from(leads).where(eq(leads.id, id))
    expect(row?.status).toBe('new'); expect(row?.priority).toBe('normal')
    expect((await connection.db.select().from(notificationOutbox)).length).toBeGreaterThan(0)
  })
  it('связывает outbox с заявкой, но не передаёт её реквизиты в Telegram',async()=>{
    const id=await create(),[lead]=await connection.db.select().from(leads).where(eq(leads.id,id))
    const [task]=await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.leadId,id));expect(task).toBeDefined()
    let payload:Record<string,unknown>={}
    const service=new TelegramNotificationService({...config,TELEGRAM_NOTIFICATION_MODE:'real',TELEGRAM_BOT_TOKEN:'123456:synthetic_test_token_not_a_real_bot_000000',TELEGRAM_ADMIN_CHAT_ID:'123',ADMIN_BASE_URL:'https://admin.example.test'},async(_url,options)=>{payload=JSON.parse(String(options?.body));return Response.json({ok:true,result:{message_id:1,chat:{id:123,type:'private'}}})})
    await processNotification(connection.db,config,service,task!.id)
    expect(payload.text).toBe('🔔 Поступила новая заявка.\n\nОткройте личный кабинет для просмотра информации.')
    for (const value of [id, `LEAD-${String(lead!.publicNumber).padStart(6,'0')}`, lead!.contact, lead!.name, lead!.message, lead!.serviceType]) {
      if (value) expect(JSON.stringify(payload)).not.toContain(value)
    }
    expect(payload.reply_markup).toEqual({inline_keyboard:[[{text:'Открыть заявки',url:'https://admin.example.test/admin/leads'}]]})
  })
  it('не отправляет реквизиты ограниченной заявки и удаляет её outbox по FK',async()=>{
    const id=await create(),[task]=await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.leadId,id))
    await connection.db.update(leads).set({processingState:'restricted'}).where(eq(leads.id,id))
    let calls=0
    const service=new TelegramNotificationService({...config,TELEGRAM_NOTIFICATION_MODE:'real',TELEGRAM_BOT_TOKEN:'123456:synthetic_test_token_not_a_real_bot_000000',TELEGRAM_ADMIN_CHAT_ID:'123'},async()=>{calls++;return Response.json({ok:true})})
    await processNotification(connection.db,config,service,task!.id)
    expect(calls).toBe(0);expect((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,task!.id)))[0]?.status).toBe('disabled')
    await connection.db.delete(leads).where(eq(leads.id,id))
    expect(await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,task!.id))).toHaveLength(0)
  })
  it('не скрывает старый открытый privacy-запрос за более чем 100 завершёнными', async () => {
    const id = await create()
    const oldest = new Date('2000-01-01T00:00:00Z')
    const [active] = await connection.db.insert(privacyRequests).values({ leadId: id, requestType: 'access', identityVerification: 'Synthetic identity verification', basisReview: 'Synthetic basis review only', actorId: adminId, createdAt: oldest }).returning({ id: privacyRequests.id })
    await connection.db.insert(privacyRequests).values(Array.from({ length: 105 }, () => ({ leadId: id, requestType: 'access' as const, identityVerification: 'Synthetic identity verification', basisReview: 'Synthetic basis review only', actorId: adminId, status: 'completed' as const, completedAt: new Date() })))
    const first = await privacyOverview(connection.db)
    expect(first.requests.filter(row => row.status === 'open').some(row => row.id === active!.id)).toBe(true)
    expect(first.counts.open).toBeGreaterThanOrEqual(1)
    expect(first.counts.completed).toBeGreaterThanOrEqual(105)
    expect(first.requests.filter(row => row.status === 'completed')).toHaveLength(25)
    const last = await privacyOverview(connection.db, { openPage: 1, historyPage: 5, retentionPage: 1 })
    expect(last.requests.filter(row => row.status === 'completed').length).toBeGreaterThanOrEqual(5)
    expect(last.requests.filter(row => row.status === 'completed').some(row => first.requests.some(initial => initial.id === row.id))).toBe(false)
  })
  it('считает все истёкшие сроки и позволяет получить записи за пределами сотни', async () => {
    const inserted = await connection.db.insert(leads).values(Array.from({ length: 105 }, () => ({ contact: randomUUID() + '@example.test', preferredContactMethod: 'email' as const, source: 'manual' as const, formId: 'retention-pagination-test', pagePath: '/admin', retentionUntil: new Date('1999-01-01T00:00:00Z') }))).returning({ id: leads.id })
    createdIds.push(...inserted.map(row => row.id))
    const first = await privacyOverview(connection.db)
    const fifth = await privacyOverview(connection.db, { openPage: 1, historyPage: 1, retentionPage: 5 })
    expect(first.counts.expired).toBeGreaterThanOrEqual(105)
    expect(first.expiring).toHaveLength(25)
    expect(fifth.expiring.length).toBeGreaterThanOrEqual(5)
    expect(fifth.expiring.some(row => first.expiring.some(initial => initial.id === row.id))).toBe(false)
  })
  it('строит реальный график по московским дням с нулями и точными границами',async()=>{
    const now=new Date('2088-02-29T21:30:00Z')
    const times=['2088-02-23T20:59:59.999Z','2088-02-23T21:00:00Z','2088-02-29T20:59:59.999Z','2088-02-29T21:00:00Z','2088-03-01T21:00:00Z']
    for(const time of times){const [row]=await connection.db.insert(leads).values({contact:randomUUID()+'@example.test',preferredContactMethod:'email',source:'manual',formId:'chart-integration',pagePath:'/admin',retentionUntil:new Date('2089-01-01'),createdAt:new Date(time)}).returning({id:leads.id});createdIds.push(row!.id)}
    const result=await dashboard(connection.db,7,now)
    expect(result.trend).toHaveLength(7)
    expect(result.trend[0]).toEqual({date:'2088-02-24',count:1})
    expect(result.trend.at(-2)).toEqual({date:'2088-02-29',count:1})
    expect(result.trend.at(-1)).toEqual({date:'2088-03-01',count:1})
    expect(result.trend.slice(1,5).every(d=>d.count===0)).toBe(true)
    expect(result.timeZone).toBe('Europe/Moscow')
  })
  it.each(quizEntry.options)('сохраняет структурированные ответы ветки %s', async branch => {
    const answers = [branch]
    while (answers.length < 5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
    const id = await create({ formId: 'quiz-main', pagePath: '/', quiz: { version: QUIZ_VERSION, answers } })
    const [row] = await connection.db.select().from(leads).where(eq(leads.id, id))
    expect(row?.quizAnswers).toEqual({ version: QUIZ_VERSION, answers })
    expect((await leadDetail(connection.db, id, adminId)).quiz?.questions).toHaveLength(5)
  })
  it('выдерживает конкурентные повторы и отклоняет изменённый payload', async () => {
    const key = randomUUID(); const input = payload()
    const results = await Promise.all(Array.from({ length: 6 }, () => submitLead(connection.db, input, key, config)))
    const id = results[0]!.leadId; createdIds.push(id)
    expect(new Set(results.map(row => row.leadId)).size).toBe(1)
    expect(results.filter(row => !row.replay)).toHaveLength(1)
    await expect(submitLead(connection.db, { ...input, message: 'Изменено' }, key, config)).rejects.toMatchObject({ status: 409 })
  })
  it('отклоняет старое согласие без частичного сохранения', async () => {
    const key = randomUUID()
    await expect(submitLead(connection.db, payload({ consent: { accepted: true, version: 'old-version' } }), key, config)).rejects.toMatchObject({ code: 'CONSENT_OUTDATED' })
    expect(await connection.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key))).toHaveLength(0)
  })
  it('откатывает всё при сбое записи outbox', async () => {
    await connection.db.execute(sql`create function integration_reject_outbox() returns trigger language plpgsql as $$ begin raise exception 'synthetic rollback'; end; $$`)
    await connection.db.execute(sql`create trigger integration_reject_outbox before insert on notification_outbox for each row execute function integration_reject_outbox()`)
    const input = payload(); const key = randomUUID()
    try {
      await expect(submitLead(connection.db, input, key, config)).rejects.toThrow()
      expect(await connection.db.select().from(leads).where(eq(leads.contact, input.contact))).toHaveLength(0)
      expect(await connection.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key))).toHaveLength(0)
    } finally {
      await connection.db.execute(sql`drop trigger integration_reject_outbox on notification_outbox`)
      await connection.db.execute(sql`drop function integration_reject_outbox()`)
    }
  })
  it('защищает неизменяемый текст согласия', async () => {
    const doc = await activeConsent(connection.db)
    await expect(connection.db.update(consentVersions).set({ documentContent: 'Попытка перезаписи' }).where(eq(consentVersions.id, doc.id))).rejects.toThrow()
  })
  it('атомарно ограничивает конкурентные запросы общим PostgreSQL-счётчиком', async () => {
    const scope = randomUUID()
    const key = createHmac('sha256', config.DATA_HMAC_SECRET).update(scope + ':synthetic-client').digest('hex')
    try {
      const results = await Promise.allSettled(Array.from({ length: 6 }, () => checkRateLimit(connection.db, scope, 'synthetic-client', config.DATA_HMAC_SECRET, 2, 60)))
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(2)
      for (const result of results) if (result.status === 'rejected') expect(result.reason).toMatchObject({ status: 429 })
    } finally { await connection.db.delete(rateLimits).where(eq(rateLimits.key, key)) }
  })
  it('обрабатывает mock несколькими worker без двойного claim', async () => {
    const id = randomUUID()
    await connection.db.insert(notificationOutbox).values({ id })
    // Предыдущие задачи тоже законно обрабатываются в mock.
    await Promise.all(Array.from({ length: 12 }, () => processNotification(connection.db, config)))
    const [task] = await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id, id))
    expect(task?.status).toBe('sent'); expect(task?.attempts).toBe(1)
  })
  it('ограничивает claim и disabled-обработку только явно выбранной задачей',async()=>{
    const ignored=randomUUID(),chosen=randomUUID()
    try{
      await connection.db.insert(notificationOutbox).values([{id:ignored},{id:chosen}])
      await processNotification(connection.db,config,undefined,chosen)
      expect((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,chosen)))[0]?.status).toBe('sent')
      expect((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,ignored)))[0]?.status).toBe('pending')
      await processNotification(connection.db,{...config,TELEGRAM_NOTIFICATION_MODE:'disabled'},undefined,ignored)
      expect((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,ignored)))[0]?.status).toBe('disabled')
      expect((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,chosen)))[0]?.status).toBe('sent')
    }finally{await connection.db.delete(notificationOutbox).where(inArray(notificationOutbox.id,[ignored,chosen]))}
  })
  it('восстанавливает просроченную аренду', async () => {
    const id = randomUUID()
    await connection.db.insert(notificationOutbox).values({ id, status: 'processing', attempts: 1, lockedUntil: new Date(Date.now() - 10000), leaseToken: randomUUID() })
    await processNotification(connection.db, config)
    const [task] = await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id, id))
    expect(task?.status).toBe('sent'); expect(task?.attempts).toBe(2)
  })
  it('сбой Telegram оставляет заявку и планирует повтор', async () => {
    const id = await create(); const taskId = randomUUID()
    await connection.db.update(notificationOutbox).set({ status: 'sent' }).where(eq(notificationOutbox.status, 'pending'))
    await connection.db.insert(notificationOutbox).values({ id: taskId })
    const service = new TelegramNotificationService({ ...config, TELEGRAM_NOTIFICATION_MODE: 'real', TELEGRAM_BOT_TOKEN: '123456:synthetic_test_token_not_a_real_bot_000000', TELEGRAM_ADMIN_CHAT_ID: '123' }, async () => new Response('{"ok":false,"parameters":{"retry_after":180}}', { status: 429 }))
    await processNotification(connection.db, config, service)
    const [task] = await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id, taskId))
    expect(task?.status).toBe('pending'); expect(task?.lastErrorCode).toBe('RATE_LIMIT'); expect(task!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 170000)
    expect(await connection.db.select().from(leads).where(eq(leads.id, id))).toHaveLength(1)
  })
  it.each(['network','timeout','403','500','malformed'] as const)('сохраняет заявку/согласие/кабинет при %s без реальной сети',async failure=>{
    const before=new Set((await connection.db.select({id:notificationOutbox.id}).from(notificationOutbox)).map(row=>row.id))
    const leadId=await create()
    const tasks=(await connection.db.select().from(notificationOutbox)).filter(row=>!before.has(row.id));expect(tasks).toHaveLength(1)
    const taskId=tasks[0]!.id
    const transport:typeof fetch=async()=>{
      if(failure==='network')throw new Error('synthetic network failure')
      if(failure==='timeout'){const e=new Error('synthetic timeout');e.name='TimeoutError';throw e}
      if(failure==='malformed')return new Response('not JSON')
      return Response.json({ok:false},{status:Number(failure)})
    }
    const service=new TelegramNotificationService({...config,TELEGRAM_NOTIFICATION_MODE:'real',TELEGRAM_BOT_TOKEN:'123456:synthetic_test_token_not_a_real_bot_000000',TELEGRAM_ADMIN_CHAT_ID:'123'},transport)
    await processNotification(connection.db,config,service,taskId)
    const [task]=await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,taskId))
    expect(task?.status).toBe(failure==='403'?'failed':'pending')
    expect(task?.attempts).toBe(1)
    expect(await connection.db.select().from(consents).where(eq(consents.leadId,leadId))).toHaveLength(1)
    expect((await leadDetail(connection.db,leadId,adminId)).id).toBe(leadId)
    if(failure==='403')expect(await processNotification(connection.db,config,undefined,taskId)).toBe(false)
    else{
      await connection.db.update(notificationOutbox).set({nextAttemptAt:new Date(Date.now()-1000)}).where(eq(notificationOutbox.id,taskId))
      await processNotification(connection.db,config,undefined,taskId)
      expect((await connection.db.select().from(notificationOutbox).where(eq(notificationOutbox.id,taskId)))[0]?.status).toBe('sent')
    }
  })
  it('вход, отзыв, неактивный пользователь и истечение сессии', async () => {
    const [user] = await connection.db.select().from(users).where(eq(users.id, adminId))
    const result = await loginAdmin(connection.db, user!.login, 'Synthetic-Admin-Password-42', config)
    const admin = await authenticate(connection.db, result.token); expect(admin.userId).toBe(adminId)
    await logoutAdmin(connection.db, admin.sessionId, adminId, true)
    await expect(authenticate(connection.db, result.token)).rejects.toMatchObject({ status: 401 })
    const fresh = await loginAdmin(connection.db, user!.login, 'Synthetic-Admin-Password-42', config)
    await connection.db.update(sessions).set({ expiresAt: new Date(Date.now() - 1) }).where(eq(sessions.userId, adminId))
    await expect(authenticate(connection.db, fresh.token)).rejects.toMatchObject({ status: 401 })
    await connection.db.update(users).set({ isActive: false }).where(eq(users.id, adminId))
    await expect(loginAdmin(connection.db, user!.login, 'Synthetic-Admin-Password-42', config)).rejects.toMatchObject({ status: 401 })
    await connection.db.update(users).set({ isActive: true }).where(eq(users.id, adminId))
  })
  it('изменения, поиск, заметки, история и конкурентное редактирование', async () => {
    const id = await create(); const before = await leadDetail(connection.db, id, adminId)
    await changeLead(connection.db, id, { status: 'contacted', priority: 'high', revision: before.updatedAt.toISOString() }, adminId)
    await expect(changeLead(connection.db, id, { status: 'spam', revision: before.updatedAt.toISOString() }, adminId)).rejects.toMatchObject({ status: 409 })
    await saveNote(connection.db, id, adminId, 'Синтетическая заметка')
    const detail = await leadDetail(connection.db, id, adminId)
    expect(detail.status).toBe('contacted'); expect(detail.notes).toHaveLength(1)
    await saveNote(connection.db, id, adminId, 'Изменённая заметка', detail.notes[0]!.id)
    await saveNote(connection.db, id, adminId, undefined, detail.notes[0]!.id)
    expect((await leadDetail(connection.db, id, adminId)).notes).toHaveLength(0)
    const result = await searchLeads(connection.db, searchSchema.parse({ search: before.contact, status: 'contacted', pageSize: 10 }))
    expect(result.items.some(row => row.id === id)).toBe(true)
    expect((await searchLeads(connection.db, searchSchema.parse({ search: "' OR 1=1 --" }))).total).toBe(0)
  })
  it('ограничивает обработку, отзывает согласие и физически уничтожает связанные данные', async () => {
    const id = await create(); await saveNote(connection.db, id, adminId, 'Синтетическая заметка до удаления')
    const access = await registerPrivacyRequest(connection.db, { leadId: id, requestType: 'access', identityVerification: 'Синтетическая проверка личности для экспорта.', basisReview: 'Запрашиваются только сведения этого субъекта.', otherBasis: false }, adminId)
    const exported = await performPrivacyAction(connection.db, access.id, { action: 'export', confirm: false }, adminId)
    expect(JSON.stringify(exported)).not.toContain(adminId)
    expect(exported).toHaveProperty('lead.id', id)
    expect(exported).toHaveProperty('notes.0.content', 'Синтетическая заметка до удаления')
    const request = await registerPrivacyRequest(connection.db, { leadId: id, requestType: 'withdrawal', identityVerification: 'Проверен синтетический запрос в тестовом окружении.', basisReview: 'Других оснований хранения нет, проверено в тесте.', otherBasis: false }, adminId)
    await performPrivacyAction(connection.db, request.id, { action: 'withdraw', confirm: true }, adminId)
    const detail = await leadDetail(connection.db, id, adminId); expect(detail.contact).toBe(''); expect(detail.consents[0]?.status).toBe('revoked')
    await expect(saveNote(connection.db, id, adminId, 'Недопустимое продолжение обработки')).rejects.toMatchObject({ status: 423 })
    const erasure = await registerPrivacyRequest(connection.db, { leadId: id, requestType: 'erasure', identityVerification: 'Личность проверена синтетически в тесте.', basisReview: 'Иных оснований нет. Уничтожение подтверждено.', otherBasis: false }, adminId)
    await expect(performPrivacyAction(connection.db, erasure.id, { action: 'destroy', confirm: false }, adminId)).rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' })
    await performPrivacyAction(connection.db, erasure.id, { action: 'destroy', confirm: true }, adminId)
    expect(await connection.db.select().from(leads).where(eq(leads.id, id))).toHaveLength(0)
    expect(await connection.db.select().from(leadNotes).where(eq(leadNotes.leadId, id))).toHaveLength(0)
    expect(await connection.db.select().from(consents).where(eq(consents.leadId, id))).toHaveLength(0)
    expect(await connection.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.leadId, id))).toHaveLength(0)
    expect(await connection.db.select().from(auditLogs).where(and(eq(auditLogs.action, 'privacy_destroyed'), eq(auditLogs.targetId, id)))).toHaveLength(1)
    const directory = '.data/destruction-evidence'
    await mkdir(directory, { recursive: true })
    const before = new Set(await readdir(directory))
    let ownedFile: string | undefined
    try {
      const result = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/destruction-evidence.ts', id], { windowsHide: true, timeout: 30000, env: { ...process.env, APP_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL!, TELEGRAM_NOTIFICATION_MODE: 'mock', BACKUP_AGE_RECIPIENT: '' } })
      expect(result.stdout).toContain('Черновик выгрузки создан')
      expect(result.stdout).not.toContain(id)
      for (const file of await readdir(directory)) {
        if (before.has(file)) continue
        const evidence = JSON.parse(await readFile(directory + '/' + file, 'utf8'))
        if (evidence.subjectReference !== id) continue
        ownedFile = directory + '/' + file
        expect(evidence.event.action).toBe('privacy_destroyed')
        expect(evidence.status).toContain('DRAFT')
        expect(evidence.event.destroyedAt).toBeTruthy()
      }
      expect(ownedFile).toBeTruthy()
    } finally { if (ownedFile) await unlink(ownedFile) }
  }, 45000)
})
