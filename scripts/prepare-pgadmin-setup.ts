import { readFile } from 'node:fs/promises'
import { prepareLocalEnv, readLocalEnv, updateEnvText, writeLocalEnv, writePrivateLocalFile } from './backend/local-env'
import { createPostgresCredential, postgresScramVerifier } from './backend/pg-scram'

const marker = 'portfolio-local:v1'
const roles = [
  { name: 'portfolio_migrator', database: 'portfolio_dev', key: 'MIGRATION_DATABASE_URL' },
  { name: 'portfolio_app', database: 'portfolio_dev', key: 'DATABASE_URL' },
  { name: 'portfolio_test_runner', database: 'portfolio_test', key: 'TEST_DATABASE_URL' },
] as const
try {
  const { values: previous } = await readLocalEnv()
  const present = roles.filter(role => previous[role.key])
  if (present.length !== 0 && present.length !== roles.length) throw new Error('URL заполнены частично. Проверьте существующие подключения вручную; они не перезаписывались.')
  const local = await prepareLocalEnv()
  const credentials = roles.map(role => {
    if (!local[role.key]) return { ...role, ...createPostgresCredential() }
    const url = new URL(local[role.key])
    if (url.hostname !== '127.0.0.1' || (url.port || '5432') !== '5432' || decodeURIComponent(url.username) !== role.name || decodeURIComponent(url.pathname.slice(1)) !== role.database) throw new Error('Существующий URL не соответствует выделенной локальной роли/базе. Пароли не менялись.')
    const password = decodeURIComponent(url.password)
    return { ...role, password, verifier: postgresScramVerifier(password) }
  })
  const { content } = await readLocalEnv()
  const urls = Object.fromEntries(credentials.map(role => [role.key, `postgresql://${role.name}:${encodeURIComponent(role.password)}@127.0.0.1:5432/${role.database}`]))
  await writeLocalEnv(updateEnvText(content, urls))
  const bootstrap = await readFile('scripts/sql/bootstrap.sql', 'utf8')
  const preflight = bootstrap.match(/DO \$\$[\s\S]*?END \$\$;/)?.[0]
  if (!preflight) throw new Error('Не найдена проверка безопасности bootstrap.sql.')
  const roleNames = roles.map(role => `'${role.name}'`).join(', ')
  const contextGuard = `DO $$ BEGIN IF current_database() <> 'postgres' THEN RAISE EXCEPTION 'Откройте Query Tool в базе postgres'; END IF; END $$;`
  const roleSql = `-- Query Tool: база postgres, существующее подключение администратора.\n${contextGuard}\n${preflight}\nDO $$\nDECLARE role_name text;\nBEGIN\n  FOREACH role_name IN ARRAY ARRAY[${roleNames}] LOOP\n    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN\n      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', role_name);\n      EXECUTE format('COMMENT ON ROLE %I IS %L', role_name, '${marker}');\n    END IF;\n  END LOOP;\nEND $$;\nSELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname IN (${roleNames}) ORDER BY rolname;\n`
  const passwords = `-- ЗАКРЫТЫЙ ЛОКАЛЬНЫЙ ФАЙЛ: содержит SCRAM verifiers, не открытые пароли.\n-- Query Tool: база postgres. Не публиковать и не присылать в чат.\n${contextGuard}\nDO $$\nDECLARE item record; role_count integer;\nBEGIN\n  SELECT count(*) INTO role_count FROM pg_authid WHERE rolname IN (${roleNames});\n  IF role_count <> 3 THEN RAISE EXCEPTION 'Сначала выполните 01-roles.sql'; END IF;\n  FOR item IN SELECT oid, rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolpassword IS NOT NULL AS has_password FROM pg_authid WHERE rolname IN (${roleNames}) LOOP\n    IF shobj_description(item.oid, 'pg_authid') IS DISTINCT FROM '${marker}' OR item.rolcanlogin OR item.has_password OR item.rolsuper OR item.rolcreatedb OR item.rolcreaterole OR item.rolreplication OR item.rolbypassrls THEN\n      RAISE EXCEPTION 'Роль % уже настроена или не относится к проекту. Пароль не менялся.', item.rolname;\n    END IF;\n  END LOOP;\n${credentials.map(role => `  ALTER ROLE "${role.name}" LOGIN PASSWORD '${role.verifier}';`).join('\n')}\nEND $$;\n`
  const files: Record<string, string> = {
    '01-roles.sql': roleSql,
    '02-set-passwords.sql': passwords,
    '03-create-dev.sql': '-- Выполнить отдельно, Auto commit ON, без BEGIN. Если база уже существует — не выполнять.\nCREATE DATABASE portfolio_dev OWNER portfolio_migrator;\n',
    '04-create-test.sql': '-- Выполнить отдельно, Auto commit ON, без BEGIN. Если база уже существует — не выполнять.\nCREATE DATABASE portfolio_test OWNER portfolio_test_runner;\n',
    '05-postgres-grants.sql': `-- База postgres. Только после успешного создания двух новых проектных баз.\n${contextGuard}\nDO $$ BEGIN\n IF (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='portfolio_dev') IS DISTINCT FROM 'portfolio_migrator' OR (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='portfolio_test') IS DISTINCT FROM 'portfolio_test_runner' THEN RAISE EXCEPTION 'Не совпадают владельцы проектных баз'; END IF;\nEND $$;\nCOMMENT ON DATABASE portfolio_dev IS '${marker}';\nCOMMENT ON DATABASE portfolio_test IS '${marker}';\nREVOKE ALL ON DATABASE portfolio_dev FROM PUBLIC;\nREVOKE ALL ON DATABASE portfolio_test FROM PUBLIC;\nGRANT CONNECT ON DATABASE portfolio_dev TO portfolio_app;\n`,
    '06-dev-before-migrations.sql': `-- Открыть НОВЫЙ Query Tool именно в portfolio_dev.\nDO $$ BEGIN IF current_database() <> 'portfolio_dev' THEN RAISE EXCEPTION 'Нужна база portfolio_dev'; END IF; END $$;\nREVOKE CREATE ON SCHEMA public FROM PUBLIC;\nGRANT USAGE, CREATE ON SCHEMA public TO portfolio_migrator;\nGRANT USAGE ON SCHEMA public TO portfolio_app;\nALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public REVOKE ALL ON TABLES FROM portfolio_app;\nALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public REVOKE ALL ON SEQUENCES FROM portfolio_app;\n`,
    '07-test-before-migrations.sql': `-- Открыть НОВЫЙ Query Tool именно в portfolio_test.\nDO $$ BEGIN IF current_database() <> 'portfolio_test' THEN RAISE EXCEPTION 'Нужна база portfolio_test'; END IF; END $$;\nREVOKE CREATE ON SCHEMA public FROM PUBLIC;\nGRANT USAGE, CREATE ON SCHEMA public TO portfolio_test_runner;\n`,
  }
  const permissions = (await readFile('scripts/sql/app-permissions.sql', 'utf8')).split(/\r?\n/).filter(line => !line.trimStart().startsWith('\\')).join('\n')
  files['08-dev-after-migrations.sql'] = `-- Только portfolio_dev, ПОСЛЕ миграций.\nDO $$ BEGIN IF current_database() <> 'portfolio_dev' THEN RAISE EXCEPTION 'Нужна база portfolio_dev'; END IF; END $$;\n${permissions}\n`
  for (const [name, sql] of Object.entries(files)) {
    if (/^\s*\\/m.test(sql)) throw new Error('В Query Tool SQL обнаружена метакоманда psql.')
    if (credentials.some(role => sql.includes(role.password))) throw new Error('Обнаружен открытый пароль в SQL; файл не записан.')
    await writePrivateLocalFile('.data/pgadmin/' + name, sql)
  }
  await writePrivateLocalFile('.data/pgadmin/prepared.json', JSON.stringify({ preparedAt: new Date().toISOString(), state: 'awaiting-pgadmin-sql', roles: roles.map(role => role.name), databases: ['portfolio_dev','portfolio_test'] }))
  process.stdout.write('SQL для pgAdmin подготовлен: .data/pgadmin/01-roles.sql … 08-dev-after-migrations.sql.\nОткрытые пароли новых ролей — только в защищённом .env, в SQL — только SCRAM verifiers.\nК PostgreSQL соединений не выполнялось; базы и роли ещё не созданы. Приём выключен, Telegram mock.\nПорядок действий: docs/pgadmin-local-setup.md.\n')
} catch (error) {
  process.stderr.write(error instanceof Error && !('code' in error) ? error.message + '\n' : 'Не удалось подготовить закрытые SQL-файлы. Credentials не выводятся.\n')
  process.exitCode = 1
}
