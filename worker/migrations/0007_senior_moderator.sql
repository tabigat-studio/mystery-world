-- 0007: роль SENIOR_MODERATOR БЕЗ пересоздания таблицы users.  ПРОЕКТ. Не применять к Production/Remote D1 без отдельного согласования.
--
-- Почему не «расширить CHECK у users.role»: в SQLite CHECK меняется только пересозданием таблицы (DROP users),
-- а на users ссылаются 24 внешних ключа, из них 22 с ON DELETE CASCADE. D1 всегда включает foreign_keys и не позволяет их выключить;
-- PRAGMA defer_foreign_keys откладывает проверки, но НЕ отключает CASCADE. Локальный опыт (tests/experiment_rebuild_hazard.py):
-- DROP TABLE users стирает sessions и т.д. Поэтому users, 0005 и 0006 НЕ ТРОГАЕМ.
--
-- Схема: users.role остаётся 'MODERATOR', а «старший» статус — отдельная строка в role_senior.
-- Эффективная роль SENIOR_MODERATOR = (users.role='MODERATOR' AND есть строка в role_senior). Это даёт:
--  * ни один пользователь не повышается этой миграцией (таблица создаётся пустой, данные не меняются);
--  * OWNER, его триггеры/индексы, last-owner защита и audit_log не затрагиваются;
--  * совместимость назад: старый Worker 3.0.1 (без 0007) видит такого человека как обычного MODERATOR (права ниже, а не выше);
--  * откат = DROP TABLE role_senior (rollback/0007_rollback.sql), без потери данных users.
-- Повторное применение безопасно: всё IF NOT EXISTS.

-- 0) ПРЕДПРОВЕРКА ДО ЛЮБЫХ ИЗМЕНЕНИЙ. Миграция применяется ТОЛЬКО если в базе ровно один OWNER и это существующий владелец MW-202588.
--    Нет OWNER / два OWNER / OWNER с другим pid / пустая база -> RAISE(ABORT): файл не применяется целиком, данные не меняются,
--    запись в журнал миграций не создаётся. Проверка срабатывает и при каждом повторном выполнении файла.
CREATE TRIGGER IF NOT EXISTS chk_senior_owner BEFORE INSERT ON migration_checks
WHEN NEW.name IN ('senior_pre','senior_ready') AND (
     (SELECT count(*) FROM users WHERE role='OWNER')<>1
  OR (SELECT count(*) FROM users WHERE role='OWNER' AND pid='MW-202588')<>1)
BEGIN SELECT RAISE(ABORT,'senior_owner_state'); END;
INSERT OR IGNORE INTO migration_checks(name,created) VALUES('senior_pre',CAST(strftime('%s','now') AS INTEGER)*1000);

CREATE TABLE IF NOT EXISTS role_senior(
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 granted_by TEXT NOT NULL,          -- pid назначившего (для расследований; основной след — audit_log)
 created INTEGER NOT NULL
);

-- 1) только для MODERATOR (ни USER, ни ADMIN, ни OWNER, ни несуществующий id)
CREATE TRIGGER IF NOT EXISTS role_senior_only_moderator BEFORE INSERT ON role_senior
WHEN (SELECT role FROM users WHERE id=NEW.user_id) IS NOT 'MODERATOR'
BEGIN SELECT RAISE(ABORT,'senior_needs_moderator'); END;

-- 2) строки неизменяемы (повышение = INSERT, понижение = DELETE; UPDATE не нужен)
CREATE TRIGGER IF NOT EXISTS role_senior_no_update BEFORE UPDATE ON role_senior
BEGIN SELECT RAISE(ABORT,'senior_immutable'); END;

-- 3) как только человек перестаёт быть MODERATOR — «старший» статус снимается автоматически (повторно роль не оживёт)
CREATE TRIGGER IF NOT EXISTS role_senior_cleanup AFTER UPDATE OF role ON users
WHEN OLD.role='MODERATOR' AND NEW.role<>'MODERATOR'
BEGIN DELETE FROM role_senior WHERE user_id=NEW.id; END;

-- 4) проверка результата: миграция никого не повысила (role_senior пуста при первом применении); состояние OWNER проверяет chk_senior_owner (выше)
CREATE TRIGGER IF NOT EXISTS chk_senior_ready BEFORE INSERT ON migration_checks
WHEN NEW.name='senior_ready' AND (SELECT count(*) FROM role_senior)<>0 AND NOT EXISTS(SELECT 1 FROM migration_checks WHERE name='senior_ready')
BEGIN SELECT RAISE(ABORT,'senior_not_ready'); END;
INSERT OR IGNORE INTO migration_checks(name,created) VALUES('senior_ready',CAST(strftime('%s','now') AS INTEGER)*1000);
