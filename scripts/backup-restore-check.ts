import pg from 'pg'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { eq, inArray } from 'drizzle-orm'
import { createDatabase } from '../server/db'
import { leads, leadEvents, leadNotes, privacyRequests, auditLogs, notificationOutbox, users } from '../server/db/schema'
import { submitLead } from '../server/services/leads'
import { activeConsent } from '../server/services/consents'
import { backendConfig } from '../server/config'
import { publicLeadSchema, QUIZ_VERSION } from '../shared/schemas/leads'
import { getQuizQuestions, quizEntry } from '../shared/quiz'
import { createPostgresCredential } from './backend/pg-scram'
import { writePrivateLocalFile } from './backend/local-env'
import { assertEmptyRestoreTarget, assertRestoreIdentity, privateDirectory, pgEnvironment, pgTool, runPg, verifyArchive } from './backend/backup-tools'

const directory = '.data/backup-restore'
const statePath = directory + '/state.json'
type State = { database: string; owner: string; app: string; ownerUrl: string; appUrl: string; marker: string; dump?: string; manifest?: Awaited<ReturnType<typeof manifest>>; archive?: Awaited<ReturnType<typeof verifyArchive>>; restored?: boolean; checked?: boolean; qaCleaned?: boolean }
const save = (state: State) => writePrivateLocalFile(statePath, JSON.stringify(state, null, 2))
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const identifier = (value: string) => '"' + value.replaceAll('"','""') + '"'
async function manifest(client: pg.Client) {
  const { rows: tables } = await client.query<{schema:string;name:string}>(`SELECT schemaname AS schema, tablename AS name FROM pg_tables WHERE schemaname IN ('public','drizzle') ORDER BY 1,2`)
  const data: Record<string,{count:number;sha256:string}> = {}
  for (const table of tables) {
    const { rows } = await client.query(`SELECT row_to_json(t)::text AS value FROM ${identifier(table.schema)}.${identifier(table.name)} t`)
    data[table.schema + '.' + table.name] = { count: rows.length, sha256: hash(rows.map(row => row.value).sort()) }
  }
  const { rows: structure } = await client.query(`SELECT n.nspname,c.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull,pg_get_expr(d.adbin,d.adrelid) AS default_value FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum WHERE n.nspname IN ('public','drizzle') AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,2,3`)
  const { rows: constraints } = await client.query(`SELECT n.nspname,c.conname,c.contype,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','drizzle') ORDER BY 1,2`)
  const { rows: indexes } = await client.query(`SELECT schemaname,tablename,indexname,indexdef FROM pg_indexes WHERE schemaname IN ('public','drizzle') ORDER BY 1,2,3`)
  const { rows: sequence } = await client.query('SELECT last_value::text,is_called FROM public.lead_number_seq')
  return { data, structure: hash(structure), constraints: hash(constraints), indexes: hash(indexes), sequence }
}
async function target(state: State, empty: boolean) {
  assertRestoreIdentity(state.ownerUrl, state.database, state.owner)
  const client = new pg.Client({connectionString:state.ownerUrl,connectionTimeoutMillis:5000})
  await client.connect()
  try {
    const {rows:[row]} = await client.query(`SELECT current_database() AS database,current_user AS role,host(inet_server_addr()) AS host,inet_server_port() AS port,pg_get_userbyid(datdba) AS owner,shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()`)
    assert.equal(row.database,state.database); assert.equal(row.role,state.owner); assert.equal(row.owner,state.owner); assert.equal(row.marker,state.marker); assert.equal(row.host,'127.0.0.1'); assert.equal(row.port,5432)
    const {rows:[flags]} = await client.query('SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=current_user')
    assert(Object.values(flags).every(value => value === false))
    if (empty) {
      const {rows:[objects]} = await client.query(`SELECT ((SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema') + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema') + (SELECT count(*) FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname NOT IN ('public','information_schema')))::int AS count`)
      const {rows:[connections]} = await client.query('SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database()')
      assertEmptyRestoreTarget(objects.count,connections.count)
    }
    return client
  } catch (error) { await client.end(); throw error }
}
try {
  const operation = process.argv[2]
  if (operation === 'prepare-target') {
    await privateDirectory(directory)
    try { await readFile(statePath); throw new Error('Комплект уже подготовлен. Повторная генерация запрещена.') } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    const sourceUrl = process.env.MIGRATION_DATABASE_URL!
    assert(new URL(sourceUrl).hostname === '127.0.0.1' && new URL(sourceUrl).pathname === '/portfolio_dev')
    const source = new pg.Client({connectionString:sourceUrl}); await source.connect()
    const suffix = randomBytes(5).toString('hex')
    const database = 'portfolio_restore_test_' + suffix, owner = 'portfolio_restore_owner_' + suffix, app = 'portfolio_restore_app_' + suffix
    try {
      const {rows} = await source.query('SELECT rolname,rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user')
      assert.equal(rows[0].rolcreatedb,false)
      const {rows: conflicts} = await source.query('SELECT datname FROM pg_database WHERE datname=$1',[database]); assert.equal(conflicts.length,0)
    } finally { await source.end() }
    const a=createPostgresCredential(), b=createPostgresCredential(), marker='portfolio-restore:v1:' + suffix
    const state:State = {database,owner,app,marker,ownerUrl:`postgresql://${owner}:${a.password}@127.0.0.1:5432/${database}`,appUrl:`postgresql://${app}:${b.password}@127.0.0.1:5432/${database}`}
    await save(state)
    await writePrivateLocalFile(directory+'/01-roles.sql',`-- Query Tool: postgres. Выполнить целиком один раз. Только новые временные роли.\nDO $$ BEGIN\nIF current_database()<>'postgres' OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('${owner}','${app}')) OR EXISTS(SELECT 1 FROM pg_database WHERE datname='${database}') THEN RAISE EXCEPTION 'Неверная база или имя уже занято. Ничего не изменено'; END IF;\nCREATE ROLE ${owner} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${a.verifier}';\nCREATE ROLE ${app} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${b.verifier}';\nCOMMENT ON ROLE ${owner} IS '${marker}';\nCOMMENT ON ROLE ${app} IS '${marker}';\nEND $$;\n`)
    await writePrivateLocalFile(directory+'/02-database.sql',`-- postgres, Auto commit ON. Отдельное выполнение без BEGIN.\nCREATE DATABASE ${database} OWNER ${owner} TEMPLATE template0;\n`)
    await writePrivateLocalFile(directory+'/03-grants.sql',`-- postgres. После успешного CREATE DATABASE, отдельно.\nDO $$ BEGIN IF current_database()<>'postgres' OR (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='${database}') IS DISTINCT FROM '${owner}' THEN RAISE EXCEPTION 'Не совпадает база/владелец'; END IF; END $$;\nCOMMENT ON DATABASE ${database} IS '${marker}';\nREVOKE ALL ON DATABASE ${database} FROM PUBLIC;\nGRANT CONNECT ON DATABASE ${database} TO ${app};\n`)
    console.log('Подготовлены три SQL-файла в .data/backup-restore. Цель: '+database+'. Пароли существующих ролей не менялись.')
  } else {
    const state:State=JSON.parse(await readFile(statePath,'utf8'))
    if (operation === 'capture') {
      assert(!state.dump,'Backup этого запуска уже сохранён.')
      assert.equal(process.env.APP_ENV,'development'); assert.equal(process.env.TELEGRAM_NOTIFICATION_MODE,'mock')
      const sourceUrl = process.env.MIGRATION_DATABASE_URL!
      assert(new URL(sourceUrl).hostname==='127.0.0.1' && new URL(sourceUrl).pathname==='/portfolio_dev')
      assert(!process.env.BACKUP_DATABASE_URL || process.env.BACKUP_DATABASE_URL===sourceUrl)
      assert(!process.env.BACKUP_AGE_RECIPIENT,'Этот QA-runner проверяет локальный незашифрованный архив; production age отдельно.')
      const connection=createDatabase(sourceUrl), ownLeads:string[]=[], ownOutbox:string[]=[], ownAudit:string[]=[], ownPrivacy:string[]=[]
      try {
        await connection.db.transaction(async tx => {
          const [admin] = await tx.select({id:users.id}).from(users).limit(1); assert(admin)
          const consent=await activeConsent(tx)
          const before=new Set((await tx.select({id:notificationOutbox.id}).from(notificationOutbox)).map(row=>row.id))
          const answers=[quizEntry.options[0]!]; while(answers.length<5) answers.push(getQuizQuestions(answers)[answers.length]!.options[0]!)
          for(const quiz of [false,true]) {
            const result=await submitLead(tx as unknown as typeof connection.db,publicLeadSchema.parse({formId:quiz?'quiz-main':'contact-main',name:'Backup QA',method:'email',contact:`restore-${randomUUID()}@example.test`,message:'Синтетическая проверка восстановления',pagePath:'/contacts',consent:{accepted:true,version:consent.version},...(quiz?{quiz:{version:QUIZ_VERSION,answers}}:{})}),randomUUID(),backendConfig({...process.env,TELEGRAM_NOTIFICATION_MODE:'disabled'}))
            ownLeads.push(result.leadId)
            await tx.update(leads).set({status:'viewed',priority:'high'}).where(eq(leads.id,result.leadId))
            await tx.insert(leadEvents).values({leadId:result.leadId,actorId:admin.id,eventType:'status_changed',changes:{statusFrom:'new',statusTo:'viewed'}})
            await tx.insert(leadNotes).values({leadId:result.leadId,authorId:admin.id,content:'Синтетическая заметка backup QA'})
            const [audit]=await tx.insert(auditLogs).values({actorId:admin.id,action:'backup_restore_qa',targetId:result.leadId}).returning({id:auditLogs.id}); ownAudit.push(audit!.id)
            const [privacy]=await tx.insert(privacyRequests).values({leadId:result.leadId,actorId:admin.id,requestType:'erasure',identityVerification:'Синтетическая QA проверка',basisReview:'Синтетические данные'}).returning({id:privacyRequests.id}); ownPrivacy.push(privacy!.id)
          }
          ownOutbox.push(...(await tx.select({id:notificationOutbox.id}).from(notificationOutbox)).filter(row=>!before.has(row.id)).map(row=>row.id))
        },{isolationLevel:'repeatable read'})
        await writePrivateLocalFile(directory+'/qa-ids.json',JSON.stringify({ownLeads,ownOutbox,ownAudit,ownPrivacy}))
        const snapshot=new pg.Client({connectionString:sourceUrl}); await snapshot.connect()
        try {
          await snapshot.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
          const {rows:[exported]}=await snapshot.query('SELECT pg_export_snapshot() AS snapshot')
          state.manifest=await manifest(snapshot)
          const backupDir=await privateDirectory(directory+'/archives')
          await new Promise<void>((ok,fail)=>{
            const child=spawn(process.execPath,['--import','tsx','scripts/backup.ts'],{env:{...process.env,BACKUP_SNAPSHOT:exported.snapshot,BACKUP_DIRECTORY:backupDir},windowsHide:true,stdio:'ignore'})
            child.on('error',()=>fail(new Error('Не удалось запустить backup CLI'))); child.on('exit',code=>code===0?ok():fail(new Error('Backup CLI завершился с ошибкой')))
          })
          const dumps=(await readdir(backupDir)).filter(name=>name.endsWith('.dump')); assert.equal(dumps.length,1)
          state.dump=resolve(backupDir,dumps[0]!); state.archive=await verifyArchive(state.dump)
          await save(state); await snapshot.query('ROLLBACK')
        } finally {await snapshot.end()}
      } finally {
        if(ownLeads.length) await connection.db.transaction(async tx=>{
          await tx.delete(privacyRequests).where(inArray(privacyRequests.id,ownPrivacy)); await tx.delete(auditLogs).where(inArray(auditLogs.id,ownAudit)); await tx.delete(leads).where(inArray(leads.id,ownLeads)); await tx.delete(notificationOutbox).where(inArray(notificationOutbox.id,ownOutbox))
        })
        await connection.pool.end(); state.qaCleaned=true; await save(state)
      }
      console.log(JSON.stringify({backup:state.archive,qaRecords:2,sourceQaCleaned:state.qaCleaned,snapshot:'exported-repeatable-read',restorePending:true}))
    } else if(operation==='verify') {
      assert(state.dump); console.log(JSON.stringify(await verifyArchive(state.dump)))
    } else if(operation==='restore') {
      assert(state.dump && !state.restored); await verifyArchive(state.dump)
      const client=await target(state,true)
      try {
        if(!process.argv.includes('--apply')) console.log('Dry-run: цель пустая, владелец/маркер/сервер проверены. Для восстановления добавьте --apply.')
        else {
          await client.end()
          await runPg(pgTool('pg_restore'),['--no-owner','--no-acl','--exit-on-error','--single-transaction','--dbname',state.database,state.dump],pgEnvironment(state.ownerUrl))
          state.restored=true; await save(state); console.log('Архив восстановлен атомарно в отдельную цель.')
        }
      } finally {await client.end().catch(()=>{})}
    } else if(operation==='check') {
      assert(state.restored && state.manifest)
      const client=await target(state,false)
      try {
        const actual=await manifest(client); assert.deepEqual(actual,state.manifest,'Структура, данные или последовательность не совпадают со snapshot.')
        await client.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC')
        const permissions=(await readFile('scripts/sql/app-permissions.sql','utf8')).split(/\r?\n/).filter(line=>!line.trimStart().startsWith('\\')).join('\n').replaceAll('portfolio_app',state.app)
        await client.query(permissions)
        state.checked=true; await save(state)
        console.log('Snapshot совпал: все таблицы/строки (SHA-256), индексы, FK/unique/check, колонки, defaults, миграции и sequence. Явные права выданы отдельной app-роли. Дополнительные проверки приложения/запретов ещё необходимы.')
      } finally {await client.end()}
    } else throw new Error('Операция: prepare-target | capture | verify | restore [--apply] | check')
  }
} catch {
  console.error('Проверка backup/restore не выполнена. Цель, архив или предусловия не прошли проверку; секреты и SQL скрыты.')
  process.exitCode=1
}
