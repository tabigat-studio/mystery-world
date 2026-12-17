-- Откат 0008 (данные синхронизации будут удалены; игровые сохранения на устройствах остаются).
DROP TABLE IF EXISTS progress_sync;
DELETE FROM d1_migrations WHERE name='0008_progress_sync.sql';
