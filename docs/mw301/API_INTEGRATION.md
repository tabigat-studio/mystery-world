# Клиент ↔ сервер
| Клиентская функция | Маршрут | Заметка |
|---|---|---|
| вход/регистрация | `POST /api/login`, `/api/register` | ответ `{token,user}` или `{twofa:true,challenge,email}` |
| 2FA | `POST /api/login/2fa {challenge,code}`, `/api/login/2fa/resend` | коды ошибок: code_invalid(+attempts_left), code_expired, too_many_attempts, challenge_invalid, twofa_no_email |
| профиль/сеансы | `GET /api/me`, `/api/sessions`, `POST /api/sessions/revoke`, `/api/logout`, `/api/logout/all` | |
| email/пароль/удаление | `POST /api/me/email`, `/api/password`, `/api/account/delete` | |
| админ | `GET /api/admin/users|reports|stats|audit|settings`, `POST /api/admin/block|unblock|role`, `PUT /api/admin/settings` | confirm-флаг в теле для опасных действий |
| прогресс | `GET /api/me/progress[?since=REV]`, `PUT /api/me/progress {base,data,device}` | **новое, локально**: 200 / `{progress:null}` / `{unchanged:true}`; 409 `conflict` / `empty_progress`; 413; 400 |
| WS | `wss://…/ws?…`, подпротокол `mw.<token>` | 4003 = сеанс завершён |
**Серверные изменения относительно замороженной 3.0.1 (локальные, требуют одобрения владельца до Production):** (1) миграция `0008_progress_sync.sql` (+rollback), (2) `src/progress.js` и регистрация в `index.js`, (3) CORS `access-control-allow-methods` теперь включает `PUT,PATCH,DELETE` — найденный в реальном браузере дефект: без него кросс-доменные `PUT /api/me/stats` и `PUT /api/admin/settings` блокируются preflight. Миграции 0005/0006/0007 не изменены (SHA-256 проверяются).
Восстановление пароля: серверного API нет — клиент честно показывает «недоступно», ничего не имитирует.
