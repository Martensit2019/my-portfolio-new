\set ON_ERROR_STOP on
-- Выполнить владельцем portfolio_dev после миграций.
GRANT USAGE ON SCHEMA public TO portfolio_app;
REVOKE ALL ON audit_logs, lead_events, consent_versions, users FROM portfolio_app;
GRANT SELECT, INSERT ON audit_logs, lead_events TO portfolio_app;
GRANT SELECT ON consent_versions, users TO portfolio_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, leads, lead_notes, consents, idempotency_keys, notification_outbox, notification_settings, privacy_requests, rate_limits TO portfolio_app;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM portfolio_app;
GRANT USAGE, SELECT ON SEQUENCE lead_number_seq TO portfolio_app;
GRANT UPDATE (session_version, updated_at) ON users TO portfolio_app;
-- Роль приложения не владеет таблицами и не может выполнять DDL.
