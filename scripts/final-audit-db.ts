import { writeFile, mkdir } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { sql } from 'drizzle-orm'
import { createDatabase } from '../server/db'
import { backendConfig } from '../server/config'
import { assertTestDatabase } from './backend/cli'
const config = backendConfig()
if (config.TELEGRAM_NOTIFICATION_MODE !== 'mock') throw new Error('Mock required')
const primary = createDatabase(config.DATABASE_URL)
const report: Record<string, unknown> = { mode: 'read-only, no global configuration changes' }
try {
  report.identity = (await primary.db.execute(sql`select current_database() as database, current_user as role, version() as version`)).rows
  report.roles = (await primary.db.execute(sql`select rolname,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls from pg_roles where rolname in ('portfolio_app','portfolio_migrator','portfolio_test_runner')`)).rows
  report.settings = (await primary.db.execute(sql`select name, setting from pg_settings where name in ('listen_addresses','port','ssl','max_connections','log_statement','log_min_error_statement','log_parameter_max_length','log_parameter_max_length_on_error','logging_collector','log_destination') order by name`)).rows
  report.indexes = (await primary.db.execute(sql`select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by tablename,indexname`)).rows
  report.tables = (await primary.db.execute(sql`select table_name,privilege_type from information_schema.role_table_grants where grantee=current_user and table_schema='public' order by table_name,privilege_type`)).rows
  report.constraints = (await primary.db.execute(sql`select contype,count(*)::int as count from pg_constraint where connamespace='public'::regnamespace group by contype`)).rows
  report.queue = (await primary.db.execute(sql`select status,count(*)::int as count from notification_outbox group by status`)).rows
  report.hbaReadable = false
  try {
    // Never read password hashes. Only rule classification, if permitted.
    report.hba = (await primary.db.execute(sql`select type,database,user_name,address,auth_method,error from pg_hba_file_rules`)).rows
    report.hbaReadable = true
  } catch { /* Application role is expected not to read administrative files. */ }
  assertTestDatabase(process.env.TEST_DATABASE_URL!)
  const test = createDatabase(process.env.TEST_DATABASE_URL!)
  try {
    const queries = {
      leadList: sql`select id,status,priority,created_at from leads order by created_at desc limit 25`,
      leadSearch: sql`select id from leads where name ilike '%synthetic%' or contact ilike '%synthetic%' order by created_at desc limit 25`,
      privacyOpen: sql`select id from privacy_requests where status='open' order by created_at,id limit 25`,
      retention: sql`select id from leads where retention_until <= now()+interval '7 days' order by retention_until,id limit 25`,
      outbox: sql`select id from notification_outbox where status='pending' and next_attempt_at <= now() order by created_at limit 1`,
      dashboard: sql`select status,count(*) from leads group by status`,
    }
    const plans: Record<string, unknown> = {}
    for (const [name, query] of Object.entries(queries)) plans[name] = (await test.db.execute(sql`explain (analyze, buffers, format json) ${query}`)).rows
    report.plans = plans
    const times: number[] = []
    let errors = 0
    // Bounded read workload: 5 batches, concurrency 4; pool unchanged (max 8).
    for (let batch=0;batch<5;batch++) await Promise.all(Array.from({ length:4 }, async () => {
      const start = performance.now()
      try { await test.db.execute(queries.leadList) } catch { errors++ }
      times.push(performance.now()-start)
    }))
    times.sort((a,b)=>a-b)
    report.databaseReadLoad = { queries:20, concurrency:4, errors, medianMs:times[10],p95Ms:times[18],pool:{total:test.pool.totalCount,idle:test.pool.idleCount,waiting:test.pool.waitingCount,max:8},limitations:'Small synthetic test database; not VPS capacity or HTTP API latency.' }
  } finally { await test.pool.end() }
  await mkdir('.data/final-technical-audit', { recursive: true })
  await writeFile('.data/final-technical-audit/database.json', JSON.stringify(report,null,2))
  console.log('Read-only PostgreSQL audit saved; no secrets printed.')
} finally { await primary.pool.end() }
