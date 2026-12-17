# Локальный запуск (только локально, без Production)
Требуется: Node 20+, Python 3, Playwright+Chromium (только для тестов).
1. Клиент: `python3 client/build.py`; `cd dist && python3 -m http.server 8080` → http://localhost:8080/
2. Сервер (локальная SQLite, не Remote D1): `cd worker && cp .dev.vars.example .dev.vars` (тестовые ключи), `npm i`, `UPTO=0008 bash scripts/restart_fresh.sh` → http://localhost:8787
3. Клиент подключается к Worker через настройку `mp.api` (в тестах подставляется локальный адрес). В Production адрес — ваш Worker.
4. Тесты: `cd worker && bash scripts/run_all.sh` (≈25–30 мин, не запускать параллельно); клиентские: `node tests/e2e_*.mjs`, `node tests/test_data.mjs` (на свежей БД, по одному).
5. Секреты (pepper, VAPID, почта) — только через `wrangler secret put`; в HTML/JS/GitHub их нет.
Применение миграции 0008 и новых маршрутов в Production — отдельное решение владельца (см. KNOWN_LIMITATIONS, SECURITY).
