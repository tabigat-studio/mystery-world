-- 3.0: push-уведомления (Web Push, без payload). Старые данные не затрагиваются.
CREATE TABLE IF NOT EXISTS push_subs(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 endpoint TEXT NOT NULL UNIQUE,
 tz TEXT NOT NULL,
 times TEXT NOT NULL,
 sound INTEGER NOT NULL DEFAULT 1,
 lang TEXT NOT NULL DEFAULT 'ru',
 enabled INTEGER NOT NULL DEFAULT 1,
 fails INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subs_en ON push_subs(enabled);
CREATE TABLE IF NOT EXISTS push_sent(
 sub_id INTEGER NOT NULL REFERENCES push_subs(id) ON DELETE CASCADE,
 k TEXT NOT NULL,
 t INTEGER NOT NULL,
 PRIMARY KEY(sub_id,k)
);
