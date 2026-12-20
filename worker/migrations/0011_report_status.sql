-- 0011: статус обработки жалоб (new по умолчанию = записи нет). Только добавляет таблицу. Откат: rollback/0011_rollback.sql
CREATE TABLE IF NOT EXISTS report_status(
  report_id INTEGER PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN('done','dismissed')),
  by_pid TEXT NOT NULL,
  at INTEGER NOT NULL
);
