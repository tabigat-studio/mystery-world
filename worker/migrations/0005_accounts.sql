-- Mystery World 3.0.1 — миграция 0005: аккаунты, роли, 2FA, сеансы, журнал.
-- ТОЛЬКО ДОБАВЛЕНИЕ. Ни одна существующая таблица/строка не удаляется и не меняется
-- (кроме добавления новых колонок со значениями по умолчанию). push_* не затрагиваются.
-- Роль OWNER этой миграцией НЕ выдаётся никому (выдаёт только 0006 по отдельному разрешению).

ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'USER' CHECK(role IN('OWNER','ADMIN','MODERATOR','USER'));
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','blocked'));
ALTER TABLE users ADD COLUMN nick_changed_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN twofa_required INTEGER NOT NULL DEFAULT 0;

-- не более одного OWNER (на уровне базы)
CREATE UNIQUE INDEX IF NOT EXISTS one_owner ON users(role) WHERE role='OWNER';
-- email уникален без учёта регистра (пустые не учитываются)
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq ON users(lower(email)) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);

-- ===== Защита OWNER на уровне базы (все триггеры BEFORE, ABORT = откат оператора) =====
-- Единственный путь в OWNER: контролируемая миграция 0006 для УЖЕ СУЩЕСТВУЮЩЕЙ записи MW-202588/daniel,
-- через одноразовый «допуск» в таблице owner_grant. Прямой UPDATE/INSERT роли OWNER всегда отклоняется.

-- 1) новую запись с ролью OWNER создать нельзя НИКОГДА (в том числе с pid MW-202588)
CREATE TRIGGER IF NOT EXISTS owner_no_insert BEFORE INSERT ON users WHEN NEW.role='OWNER'
BEGIN SELECT RAISE(ABORT,'owner_insert_denied'); END;
-- 2) pid владельца зарезервирован: новую запись с ним создать нельзя
CREATE TRIGGER IF NOT EXISTS owner_pid_reserved BEFORE INSERT ON users WHEN NEW.pid='MW-202588'
BEGIN SELECT RAISE(ABORT,'owner_pid_reserved'); END;
-- 3) вставка, пересекающаяся с записью OWNER по pid / логину / id / email (без учёта регистра), запрещена —
--    и обычный INSERT, и INSERT OR REPLACE (REPLACE удаляет конфликтующую строку БЕЗ вызова триггера удаления)
CREATE TRIGGER IF NOT EXISTS owner_no_replace BEFORE INSERT ON users
WHEN EXISTS(SELECT 1 FROM users o WHERE (o.role='OWNER' OR o.pid='MW-202588') AND (o.pid=NEW.pid OR lower(o.username)=lower(NEW.username) OR o.id=NEW.id
      OR (o.email IS NOT NULL AND NEW.email IS NOT NULL AND lower(o.email)=lower(NEW.email))))
BEGIN SELECT RAISE(ABORT,'owner_replace_denied'); END;
-- 3b) то же для UPDATE OR REPLACE: нельзя перевести чужую строку в конфликт с OWNER (иначе OWNER будет молча удалён)
CREATE TRIGGER IF NOT EXISTS owner_no_replace_upd BEFORE UPDATE OF id,pid,username,email ON users
WHEN OLD.pid<>'MW-202588' AND EXISTS(SELECT 1 FROM users o WHERE (o.role='OWNER' OR o.pid='MW-202588') AND o.id<>OLD.id AND (o.pid=NEW.pid OR lower(o.username)=lower(NEW.username) OR o.id=NEW.id
      OR (o.email IS NOT NULL AND NEW.email IS NOT NULL AND lower(o.email)=lower(NEW.email))))
BEGIN SELECT RAISE(ABORT,'owner_replace_denied'); END;
-- 3c) email владельца зарезервирован за записью MW-202588: никто другой не может занять его до миграции 0006
CREATE TRIGGER IF NOT EXISTS owner_email_reserved_ins BEFORE INSERT ON users
WHEN NEW.email IS NOT NULL AND lower(NEW.email)='malyuskinyt@gmail.com' AND NEW.pid<>'MW-202588'
BEGIN SELECT RAISE(ABORT,'owner_email_reserved'); END;
CREATE TRIGGER IF NOT EXISTS owner_email_reserved_upd BEFORE UPDATE OF email ON users
WHEN NEW.email IS NOT NULL AND lower(NEW.email)='malyuskinyt@gmail.com' AND NEW.pid<>'MW-202588'
BEGIN SELECT RAISE(ABORT,'owner_email_reserved'); END;
-- 4) назначить OWNER обновлением можно только записи MW-202588 при наличии допуска owner_grant
CREATE TRIGGER IF NOT EXISTS owner_no_grant BEFORE UPDATE OF role ON users
WHEN NEW.role='OWNER' AND OLD.role<>'OWNER'
 AND NOT (OLD.pid='MW-202588' AND EXISTS(SELECT 1 FROM owner_grant WHERE pid=OLD.pid))
BEGIN SELECT RAISE(ABORT,'owner_grant_denied'); END;
-- 4b) повышение возможно только вместе с обязательной 2FA (twofa_required=1)
CREATE TRIGGER IF NOT EXISTS owner_grant_needs_2fa BEFORE UPDATE OF role ON users
WHEN NEW.role='OWNER' AND OLD.role<>'OWNER' AND NEW.twofa_required<>1
BEGIN SELECT RAISE(ABORT,'owner_grant_2fa_required'); END;
-- 4c) любое повышение до OWNER журналируется В ТОМ ЖЕ операторе (атомарно с UPDATE)
CREATE TRIGGER IF NOT EXISTS owner_promoted_audit AFTER UPDATE OF role ON users
WHEN NEW.role='OWNER' AND OLD.role<>'OWNER'
BEGIN INSERT INTO audit_log(actor_id,actor_pid,action,target_pid,detail,created)
 VALUES(NULL,'DB_TRIGGER','owner_promoted',NEW.pid,'role set to OWNER',CAST(strftime('%s','now') AS INTEGER)*1000); END;
-- 5) запись OWNER нельзя понизить, заблокировать, сменить ей id/pid/логин, снять обязательную 2FA
CREATE TRIGGER IF NOT EXISTS owner_no_change BEFORE UPDATE OF role,status,pid,id,username,twofa_required ON users
WHEN OLD.role='OWNER' AND (NEW.role<>'OWNER' OR NEW.status<>OLD.status OR NEW.pid<>OLD.pid OR NEW.id<>OLD.id
  OR NEW.username<>OLD.username OR NEW.twofa_required<>1)
BEGIN SELECT RAISE(ABORT,'owner_protected'); END;
-- 6) запись OWNER нельзя удалить
CREATE TRIGGER IF NOT EXISTS owner_no_delete BEFORE DELETE ON users WHEN OLD.role='OWNER'
BEGIN SELECT RAISE(ABORT,'owner_protected'); END;

-- допуск на повышение: одна строка на весь срок жизни базы (PRIMARY KEY), создаётся только миграцией 0006
CREATE TABLE IF NOT EXISTS owner_grant(pid TEXT PRIMARY KEY, created INTEGER NOT NULL);
-- Каждое условие проверяется отдельным триггером ДО записи допуска: нарушение = ошибка = миграция прерывается
CREATE TRIGGER IF NOT EXISTS og_only_owner_pid BEFORE INSERT ON owner_grant WHEN NEW.pid<>'MW-202588'
BEGIN SELECT RAISE(ABORT,'grant_wrong_pid'); END;
CREATE TRIGGER IF NOT EXISTS og_account_missing BEFORE INSERT ON owner_grant
WHEN NOT EXISTS(SELECT 1 FROM users WHERE pid=NEW.pid)
BEGIN SELECT RAISE(ABORT,'grant_account_missing'); END;
CREATE TRIGGER IF NOT EXISTS og_pid_username_mismatch BEFORE INSERT ON owner_grant
WHEN NOT EXISTS(SELECT 1 FROM users WHERE pid=NEW.pid AND lower(username)='daniel')
  OR (SELECT COUNT(*) FROM users WHERE pid=NEW.pid OR lower(username)='daniel')<>1
BEGIN SELECT RAISE(ABORT,'grant_pid_username_mismatch'); END;
CREATE TRIGGER IF NOT EXISTS og_owner_exists BEFORE INSERT ON owner_grant
WHEN EXISTS(SELECT 1 FROM users WHERE role='OWNER')
BEGIN SELECT RAISE(ABORT,'grant_owner_exists'); END;
CREATE TRIGGER IF NOT EXISTS og_email_taken BEFORE INSERT ON owner_grant
WHEN EXISTS(SELECT 1 FROM users WHERE lower(email)='malyuskinyt@gmail.com')
BEGIN SELECT RAISE(ABORT,'grant_email_taken'); END;
CREATE TRIGGER IF NOT EXISTS og_not_user_role BEFORE INSERT ON owner_grant
WHEN NOT EXISTS(SELECT 1 FROM users WHERE pid=NEW.pid AND role='USER' AND status='active')
BEGIN SELECT RAISE(ABORT,'grant_account_not_plain_user'); END;
-- допуск нельзя заменить: ни INSERT OR REPLACE / REPLACE INTO (замена = DELETE без вызова og_no_delete), ни INSERT OR IGNORE.
-- 0006 вставляет допуск только если его нет (INSERT … SELECT … WHERE NOT EXISTS), поэтому для неё этот триггер не мешает.
CREATE TRIGGER IF NOT EXISTS og_no_replace BEFORE INSERT ON owner_grant
WHEN EXISTS(SELECT 1 FROM owner_grant WHERE pid=NEW.pid)
BEGIN SELECT RAISE(ABORT,'grant_exists'); END;
CREATE TRIGGER IF NOT EXISTS og_no_delete BEFORE DELETE ON owner_grant BEGIN SELECT RAISE(ABORT,'grant_permanent'); END;
CREATE TRIGGER IF NOT EXISTS og_no_update BEFORE UPDATE ON owner_grant BEGIN SELECT RAISE(ABORT,'grant_permanent'); END;

-- контрольные проверки миграций: запись в migration_checks падает, если результат не тот
CREATE TABLE IF NOT EXISTS migration_checks(name TEXT PRIMARY KEY, created INTEGER NOT NULL);
-- Проверка состояния при КАЖДОМ запуске 0006 (в т.ч. продолжение после обрыва). Допустимы РОВНО два состояния:
--  A) «до повышения»: Daniel — активный USER (единственная запись по pid/логину), OWNER в базе нет, email свободен
--     (допуск может уже быть создан прошлым оборванным запуском);
--  B) «повышение выполнено»: Daniel — единственный OWNER, email владельца, 2FA включена, допуск есть,
--     ровно одна запись аудита owner_promoted.
-- Любое другое сочетание — противоречивое состояние: ошибка, данные не меняются.
CREATE TRIGGER IF NOT EXISTS chk_grant_ready_pre BEFORE INSERT ON migration_checks
WHEN NEW.name='grant_ready' AND NOT EXISTS(SELECT 1 FROM users WHERE role='OWNER')
 AND NOT ( (SELECT COUNT(*) FROM users WHERE pid='MW-202588' OR lower(username)='daniel')=1
   AND EXISTS(SELECT 1 FROM users WHERE pid='MW-202588' AND lower(username)='daniel' AND role='USER' AND status='active')
   AND NOT EXISTS(SELECT 1 FROM users WHERE lower(email)='malyuskinyt@gmail.com') )
BEGIN SELECT RAISE(ABORT,'check_state_inconsistent_before_promotion'); END;
CREATE TRIGGER IF NOT EXISTS chk_grant_ready_post BEFORE INSERT ON migration_checks
WHEN NEW.name='grant_ready' AND EXISTS(SELECT 1 FROM users WHERE role='OWNER')
 AND NOT ( (SELECT COUNT(*) FROM users WHERE role='OWNER')=1
   AND (SELECT COUNT(*) FROM users WHERE pid='MW-202588' OR lower(username)='daniel')=1
   AND EXISTS(SELECT 1 FROM users WHERE role='OWNER' AND pid='MW-202588' AND lower(username)='daniel' AND lower(email)='malyuskinyt@gmail.com' AND twofa_required=1 AND status='active')
   AND EXISTS(SELECT 1 FROM owner_grant WHERE pid='MW-202588')
   AND (SELECT COUNT(*) FROM audit_log WHERE action='owner_promoted' AND target_pid='MW-202588')=1 )
BEGIN SELECT RAISE(ABORT,'check_state_inconsistent_after_promotion'); END;
CREATE TRIGGER IF NOT EXISTS chk_owner_promoted BEFORE INSERT ON migration_checks WHEN NEW.name='owner_promoted'
 AND (SELECT COUNT(*) FROM users WHERE role='OWNER' AND pid='MW-202588' AND lower(username)='daniel'
        AND twofa_required=1 AND lower(email)='malyuskinyt@gmail.com')<>1
BEGIN SELECT RAISE(ABORT,'check_owner_promoted_failed'); END;
CREATE TRIGGER IF NOT EXISTS chk_owner_audit_grant BEFORE INSERT ON migration_checks WHEN NEW.name='owner_promoted'
 AND ( NOT EXISTS(SELECT 1 FROM owner_grant WHERE pid='MW-202588')
    OR (SELECT COUNT(*) FROM audit_log WHERE action='owner_promoted' AND target_pid='MW-202588')<>1 )
BEGIN SELECT RAISE(ABORT,'check_owner_grant_or_audit_failed'); END;
CREATE TRIGGER IF NOT EXISTS chk_one_owner BEFORE INSERT ON migration_checks WHEN NEW.name='owner_promoted'
 AND (SELECT COUNT(*) FROM users WHERE role='OWNER')<>1
BEGIN SELECT RAISE(ABORT,'check_exactly_one_owner_failed'); END;

-- одноразовые коды (хранятся только хеши)
CREATE TABLE IF NOT EXISTS email_codes(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK(purpose IN('login','new_device','critical','verify_email','change_email','reset_password','delete_account')),
 code_hash TEXT NOT NULL,
 salt TEXT NOT NULL,
 target TEXT,
 expires INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 used INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS email_codes_user ON email_codes(user_id,purpose,created);

-- история входов
CREATE TABLE IF NOT EXISTS login_history(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 login TEXT,
 ok INTEGER NOT NULL,
 reason TEXT,
 ip_hash TEXT,
 ua TEXT,
 created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_history_user ON login_history(user_id,created);

-- устройства/сеансы (связаны с sessions по хешу токена; отозванный сеанс = revoked)
CREATE TABLE IF NOT EXISTS devices(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 fingerprint TEXT NOT NULL,
 label TEXT NOT NULL DEFAULT '',
 ua TEXT NOT NULL DEFAULT '',
 trusted INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL,
 last_active INTEGER NOT NULL,
 revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS devices_user ON devices(user_id,revoked);
CREATE INDEX IF NOT EXISTS devices_fp ON devices(user_id,fingerprint);

-- журнал действий (дописывается, не редактируется)
CREATE TABLE IF NOT EXISTS audit_log(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
 actor_pid TEXT,
 action TEXT NOT NULL,
 target_pid TEXT,
 detail TEXT,
 ip_hash TEXT,
 created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_created ON audit_log(created);
CREATE INDEX IF NOT EXISTS audit_action ON audit_log(action,created);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_append_only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_replace BEFORE INSERT ON audit_log WHEN NEW.id IS NOT NULL AND EXISTS(SELECT 1 FROM audit_log WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'audit_append_only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_append_only'); END;

-- счётчик новых ID вида MW-2026-000001 (выдача атомарна на сервере)
CREATE TABLE IF NOT EXISTS pid_seq(year INTEGER PRIMARY KEY, last INTEGER NOT NULL);

-- настройки безопасности (OWNER); архитектура «2FA для всех» включается значением, без переписывания
CREATE TABLE IF NOT EXISTS app_settings(
 key TEXT PRIMARY KEY,
 value TEXT NOT NULL,
 updated INTEGER NOT NULL
);
INSERT OR IGNORE INTO app_settings(key,value,updated) VALUES('twofa_all','0',0),('twofa_staff','1',0),('signup_open','1',0);
