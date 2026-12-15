-- 3.0: приватность статистики, статистика по географии, значки событий (старые данные не затрагиваются)
ALTER TABLE users ADD COLUMN share TEXT NOT NULL DEFAULT 'mao';
CREATE TABLE IF NOT EXISTS profile_stats(
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 data TEXT NOT NULL,
 updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS badges(
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 badge TEXT NOT NULL,
 earned INTEGER NOT NULL,
 version TEXT NOT NULL,
 PRIMARY KEY(user_id,badge)
);
