-- 2.7: публичные комнаты для подбора случайных игроков (старые данные не затрагиваются)
ALTER TABLE rooms ADD COLUMN pub INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_rooms_pub ON rooms(pub,status,expires);
