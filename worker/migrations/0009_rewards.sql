-- 0009: серверные ежедневные награды, ежедневный вызов, журнал экономики (REWARDS & PROGRESS 3.1).
-- Только ДОБАВЛЯЕТ таблицы (IF NOT EXISTS). Существующие данные не затрагиваются. Откат: rollback/0009_rollback.sql
-- День = UTC-дата 'YYYY-MM-DD', вычисляется сервером. Идемпотентность — через UNIQUE.
CREATE TABLE IF NOT EXISTS economy_ledger(
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL,            -- 'daily' | 'challenge' | ...
  period     TEXT    NOT NULL,            -- UTC-день / неделя
  coins      INTEGER NOT NULL DEFAULT 0 CHECK(coins>=0 AND coins<=100000),
  xp         INTEGER NOT NULL DEFAULT 0 CHECK(xp>=0 AND xp<=100000),
  meta       TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(user_id,kind,period)
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON economy_ledger(user_id,created_at);
CREATE TABLE IF NOT EXISTS daily_rewards(
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_day   TEXT    NOT NULL,
  streak     INTEGER NOT NULL DEFAULT 1 CHECK(streak>=1),
  total      INTEGER NOT NULL DEFAULT 1,
  updated    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_results(
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        TEXT    NOT NULL,
  score      INTEGER NOT NULL CHECK(score>=0 AND score<=100),
  total      INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,day)
);
CREATE INDEX IF NOT EXISTS idx_dres_day ON daily_results(day,score DESC,created_at);
