-- Откат 0009 (серверные записи наград и вызовов будут удалены; сохранения на устройствах остаются).
DROP TABLE IF EXISTS daily_results;
DROP TABLE IF EXISTS daily_rewards;
DROP TABLE IF EXISTS economy_ledger;
DELETE FROM d1_migrations WHERE name='0009_rewards.sql';
