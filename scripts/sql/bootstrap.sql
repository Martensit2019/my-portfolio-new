\set ON_ERROR_STOP on
-- Запускать в psql административной ролью существующего PostgreSQL.
-- Пароли запрашиваются psql без записи в командную строку или этот файл.
-- Сначала проверяются все совпадающие имена. Чужие объекты не присваиваются проекту.
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT oid, rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles
    WHERE rolname IN ('portfolio_migrator', 'portfolio_app', 'portfolio_test_runner') LOOP
    IF shobj_description(item.oid, 'pg_authid') IS DISTINCT FROM 'portfolio-local:v1'
      OR item.rolsuper OR item.rolcreatedb OR item.rolcreaterole OR item.rolreplication OR item.rolbypassrls THEN
      RAISE EXCEPTION 'Existing role % is not a verified project role; no changes applied', item.rolname;
    END IF;
  END LOOP;
  FOR item IN SELECT d.oid, d.datname, r.rolname AS owner FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba
    WHERE datname IN ('portfolio_dev', 'portfolio_test') LOOP
    IF shobj_description(item.oid, 'pg_database') IS DISTINCT FROM 'portfolio-local:v1'
      OR item.owner <> (CASE item.datname WHEN 'portfolio_dev' THEN 'portfolio_migrator' ELSE 'portfolio_test_runner' END) THEN
      RAISE EXCEPTION 'Existing database % is not a verified project database; no changes applied', item.datname;
    END IF;
  END LOOP;
END $$;
SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='portfolio_migrator') AS new_migrator,
       NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='portfolio_app') AS new_app,
       NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='portfolio_test_runner') AS new_test \gset
\if :new_migrator
CREATE ROLE portfolio_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
COMMENT ON ROLE portfolio_migrator IS 'portfolio-local:v1';
\password portfolio_migrator
\endif
\if :new_app
CREATE ROLE portfolio_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
COMMENT ON ROLE portfolio_app IS 'portfolio-local:v1';
\password portfolio_app
\endif
\if :new_test
CREATE ROLE portfolio_test_runner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
COMMENT ON ROLE portfolio_test_runner IS 'portfolio-local:v1';
\password portfolio_test_runner
\endif
SELECT 'CREATE DATABASE portfolio_dev OWNER portfolio_migrator' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='portfolio_dev') \gexec
SELECT 'CREATE DATABASE portfolio_test OWNER portfolio_test_runner' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='portfolio_test') \gexec
COMMENT ON DATABASE portfolio_dev IS 'portfolio-local:v1';
COMMENT ON DATABASE portfolio_test IS 'portfolio-local:v1';
REVOKE ALL ON DATABASE portfolio_dev FROM PUBLIC;
REVOKE ALL ON DATABASE portfolio_test FROM PUBLIC;
GRANT CONNECT ON DATABASE portfolio_dev TO portfolio_app;
\connect portfolio_dev
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO portfolio_app;
ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public REVOKE ALL ON TABLES FROM portfolio_app;
ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public REVOKE ALL ON SEQUENCES FROM portfolio_app;
-- Доступ только к конкретным таблицам выдаётся app-permissions.sql после миграций.
\connect portfolio_test
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
-- Production база здесь намеренно не создаётся.
