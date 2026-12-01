import { input, password } from '@inquirer/prompts'
import pg from 'pg'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { prepareLocalEnv, readLocalEnv, updateEnvText, writeLocalEnv } from './backend/local-env'
import { createPostgresCredential } from './backend/pg-scram'

const host = '127.0.0.1'; const port = 5432; const marker = 'portfolio-local:v1'
const roles = [
  { name: 'portfolio_migrator', database: 'portfolio_dev', key: 'MIGRATION_DATABASE_URL' },
  { name: 'portfolio_app', database: 'portfolio_dev', key: 'DATABASE_URL' },
  { name: 'portfolio_test_runner', database: 'portfolio_test', key: 'TEST_DATABASE_URL' },
] as const
const databases = [{ name: 'portfolio_dev', owner: 'portfolio_migrator' }, { name: 'portfolio_test', owner: 'portfolio_test_runner' }] as const
const identifier = (name: string) => { if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error('Некорректное имя объекта.'); return '"' + name + '"' }
const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'"
const credentials = new Map<string, string>()
let admin: pg.Client | undefined
let phase = 'подготовка'
try {
  const local = await prepareLocalEnv()
  for (const role of roles) {
    if (local[role.key]) {
      const url = new URL(local[role.key])
      if (url.hostname !== host || (url.port || '5432') !== String(port) || decodeURIComponent(url.username) !== role.name || decodeURIComponent(url.pathname.slice(1)) !== role.database) throw new Error('Существующие URL не соответствуют локальным проектным базам. Они не будут перезаписаны.')
      credentials.set(role.name, decodeURIComponent(url.password))
    }
  }
  process.stdout.write('Настраиваются только portfolio_dev / portfolio_test и три выделенные роли.\nПароль существующего администратора вводится скрыто и не сохраняется. Новым ролям будут назначены случайные пароли только в защищённом .env.\n')
  const login = (await input({ message: 'Существующий администратор PostgreSQL:', default: 'postgres' })).trim()
  const secret = await password({ message: 'Его пароль PostgreSQL (скрытый ввод):', mask: '*' })
  phase = 'авторизация PostgreSQL'
  admin = new pg.Client({ host, port, database: 'postgres', user: login, password: secret, connectionTimeoutMillis: 5000, application_name: 'portfolio-local-setup' })
  await admin.connect()
  phase = 'проверка совпадающих имён'
  const bootstrap = await readFile('scripts/sql/bootstrap.sql', 'utf8')
  const preflight = bootstrap.match(/DO \$\$[\s\S]*?END \$\$;/)?.[0]
  if (!preflight) throw new Error('Не найдена проверка безопасности bootstrap.sql.')
  await admin.query(preflight)
  const existing = await admin.query<{ rolname: string }>('SELECT rolname FROM pg_roles WHERE rolname = ANY($1)', [roles.map(role => role.name)])
  const existingNames = new Set(existing.rows.map(role => role.rolname))
  // Проверяем все роли до изменения объектов. Чужие/неизвестные пароли не подбираются.
  for (const role of roles) if (existingNames.has(role.name) && !credentials.get(role.name)) throw new Error(`Роль ${role.name} уже создана, но её URL отсутствует в .env. Добавьте существующие credentials вручную; пароль роли не менялся.`)
  phase = 'создание выделенных ролей'
  await admin.query('BEGIN')
  try {
    for (const role of roles) if (!existingNames.has(role.name)) {
      const generated = createPostgresCredential()
      await admin.query(`CREATE ROLE ${identifier(role.name)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${literal(generated.verifier)}`)
      await admin.query(`COMMENT ON ROLE ${identifier(role.name)} IS ${literal(marker)}`)
      credentials.set(role.name, generated.password)
    }
    const current = await readLocalEnv()
    const urls: Record<string, string> = {}
    for (const role of roles) urls[role.key] = `postgresql://${role.name}:${encodeURIComponent(credentials.get(role.name)!)}@${host}:${port}/${role.database}`
    // Сначала защищённый файл, затем commit ролей: сбой записи не потеряет новый пароль.
    await writeLocalEnv(updateEnvText(current.content, urls))
    await admin.query('COMMIT')
  } catch (error) { await admin.query('ROLLBACK'); throw error }
  phase = 'создание выделенных баз'
  for (const database of databases) {
    const result = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database.name])
    if (!result.rowCount) {
      await admin.query(`CREATE DATABASE ${identifier(database.name)} OWNER ${identifier(database.owner)}`)
      await admin.query(`COMMENT ON DATABASE ${identifier(database.name)} IS ${literal(marker)}`)
    }
    await admin.query(`REVOKE ALL ON DATABASE ${identifier(database.name)} FROM PUBLIC`)
  }
  await admin.query('GRANT CONNECT ON DATABASE portfolio_dev TO portfolio_app')
  phase = 'права public и соединения'
  for (const database of databases) {
    const owner = new pg.Client({ host, port, database: database.name, user: database.owner, password: credentials.get(database.owner), connectionTimeoutMillis: 5000 })
    try {
      await owner.connect()
      await owner.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC')
      if (database.name === 'portfolio_dev') {
        await owner.query('GRANT USAGE ON SCHEMA public TO portfolio_app')
        await owner.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM portfolio_app')
        await owner.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM portfolio_app')
      }
    } finally { await owner.end().catch(() => {}) }
  }
  for (const role of roles) {
    const connection = new pg.Client({ host, port, database: role.database, user: role.name, password: credentials.get(role.name), connectionTimeoutMillis: 5000 })
    try { await connection.connect(); const identity = await connection.query('SELECT current_user AS role, current_database() AS database'); if (identity.rows[0].role !== role.name || identity.rows[0].database !== role.database) throw new Error('Несовпадение роли/базы.') }
    finally { await connection.end().catch(() => {}) }
  }
  const final = await readLocalEnv()
  await writeLocalEnv(updateEnvText(final.content, { LEAD_COLLECTION_ENABLED: 'true' }))
  await mkdir('.data', { recursive: true })
  await writeFile('.data/local-postgres-setup.json', JSON.stringify({ completedAt: new Date().toISOString(), databases: databases.map(database => database.name), roles: roles.map(role => role.name) }), { mode: 0o600 })
  process.stdout.write('Локальные базы и роли готовы; три подключения проверены. .env защищён, Telegram mock.\nСледующие команды: npm run db:migrate; npm run db:permissions; npm run test:integration.\nПароль владельца для кабинета задаётся отдельно: npm run admin:create.\n')
} catch (error) {
  const safe = error instanceof Error && !('code' in error) ? error.message : 'Проверьте пароль, права администратора и доступность PostgreSQL. SQL и секреты не выводятся.'
  const code = (error as { code?: unknown })?.code
  const safeCode = typeof code === 'string' && /^[A-Z0-9_]{3,24}$/.test(code) ? ` Код: ${code}.` : ''
  process.stderr.write(`Настройка остановлена (${phase}). ${safe}${safeCode}\n`)
  process.exitCode = 1
} finally { await admin?.end().catch(() => {}) }
