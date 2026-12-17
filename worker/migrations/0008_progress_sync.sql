-- 0008: синхронизация игрового прогресса между устройствами (ЛОКАЛЬНО; в Production не применялась).
-- Только добавляет таблицу. 0005/0006/0007 не затрагиваются. Откат: rollback/0008_rollback.sql (DROP TABLE progress_sync).
CREATE TABLE IF NOT EXISTS progress_sync(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rev     INTEGER NOT NULL CHECK(rev>=1),
  data    TEXT    NOT NULL CHECK(length(data)<=200000 AND json_valid(data)),
  size    INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  device  TEXT
);
