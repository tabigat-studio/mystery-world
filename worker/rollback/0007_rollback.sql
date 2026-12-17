-- Откат 0007 (РУЧНОЙ, не лежит в migrations/). Безопасен: users, OWNER и audit_log не затрагиваются.
-- Последствие: все SENIOR_MODERATOR становятся обычными MODERATOR (права уменьшаются, не растут).
-- ПЕРЕД откатом сохранить список (для возможного повторного назначения):  SELECT u.pid,s.created FROM role_senior s JOIN users u ON u.id=s.user_id;
DROP TRIGGER IF EXISTS role_senior_cleanup;
DROP TRIGGER IF EXISTS role_senior_no_update;
DROP TRIGGER IF EXISTS role_senior_only_moderator;
DROP TRIGGER IF EXISTS chk_senior_ready;
DROP TRIGGER IF EXISTS chk_senior_owner;
DROP TABLE IF EXISTS role_senior;
DELETE FROM migration_checks WHERE name IN ('senior_pre','senior_ready');
-- Если миграция применялась через `wrangler d1 migrations apply`, запись о ней в d1_migrations:
-- DELETE FROM d1_migrations WHERE name='0007_senior_moderator.sql';   -- только если откат и Worker-часть откачены вместе
