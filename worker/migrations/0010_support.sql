-- 0010: Contact Admin — обращения игроков, переписка, очередь писем. Только добавляет таблицы. Откат: rollback/0010_rollback.sql
CREATE TABLE IF NOT EXISTS support_tickets(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN('new','progress','waiting','resolved','closed')),
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  unread_user INTEGER NOT NULL DEFAULT 0,
  unread_admin INTEGER NOT NULL DEFAULT 1,
  fp TEXT
);
CREATE INDEX IF NOT EXISTS idx_st_user ON support_tickets(user_id,updated DESC);
CREATE INDEX IF NOT EXISTS idx_st_status ON support_tickets(status,updated DESC);
CREATE TABLE IF NOT EXISTS support_messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK(author IN('user','admin','system')),
  author_id INTEGER,
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sm_ticket ON support_messages(ticket_id,id);
CREATE TABLE IF NOT EXISTS support_outbox(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  message_id INTEGER,
  to_email TEXT NOT NULL,
  to_kind TEXT NOT NULL CHECK(to_kind IN('admin','user')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN('pending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_try INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created INTEGER NOT NULL,
  sent INTEGER
);
CREATE INDEX IF NOT EXISTS idx_so_state ON support_outbox(state,next_try);
CREATE INDEX IF NOT EXISTS idx_so_ticket ON support_outbox(ticket_id);
CREATE TABLE IF NOT EXISTS support_prefs(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email_on INTEGER NOT NULL DEFAULT 1
);
