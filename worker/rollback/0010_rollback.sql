DROP TABLE IF EXISTS support_prefs;
DROP TABLE IF EXISTS support_outbox;
DROP TABLE IF EXISTS support_messages;
DROP TABLE IF EXISTS support_tickets;
DELETE FROM d1_migrations WHERE name='0010_support.sql';
