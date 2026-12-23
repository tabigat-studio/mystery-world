// Mystery World 3.0.1 — аккаунты, сеансы, 2FA. Подключается из index.js: accountRoutes(R,deps)
import {sha,rndHex,ctEq,code6,codeHash,ipHash,settings,needs2fa,rlPeek,rlHit,rlDel,audit,auditStmt,guardStmt,GUARD_FAIL,revokeStmts,loginLog,maskEmail,dropSettingsCache} from './sec.js';
import {sendCode,MailError} from './mail.js';
const DAY=864e5,CODE_TTL=5*60e3,MAX_TRIES=5,EMAIL_RE=/^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>"]{2,}$/,RESERVED=new Set(['owner','admin','administrator','moderator','support','system','mystery_world','mysteryworld','root']);
const MSG={mail_not_configured:503,mail_domain_not_verified:503,mail_rate:503,mail_failed:503};
export function accountRoutes(R,D){const{J,E,body,rl,now,clean,AV,pbk,me,ip,kick}=D;
 const uaOf=r=>String(r.headers.get('user-agent')||'').slice(0,120);
 const label=ua=>/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'?';
 /** выдача сеанса + запись устройства. twofa=1 только после реально пройденной проверки кода */
 async function mkSession(env,r,u,twofa){const t=rndHex(32),th=await sha(t),ih=await ipHash(env,ip(r)),ua=uaOf(r);
  await env.DB.batch([env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(th,u.id,now()+30*DAY),
   env.DB.prepare('INSERT INTO devices(user_id,token_hash,fingerprint,label,ua,trusted,created,last_active,revoked) VALUES(?,?,?,?,?,?,?,?,0)').bind(u.id,th,(await sha(ua+'|'+ih)).slice(0,16),label(ua),ua,twofa?1:0,now(),now())]);
  if(Math.random()<.05)await env.DB.batch([env.DB.prepare('DELETE FROM devices WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires<?)').bind(now()),env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now())]);
  return t}
 const revokeAll=async(env,uid,exceptHash)=>{await env.DB.batch([env.DB.prepare('UPDATE devices SET revoked=1 WHERE user_id=? AND token_hash<>?').bind(uid,exceptHash||''),env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(uid,exceptHash||'')])};
 D.revokeAll=revokeAll;
 async function newPid(env){const y=new Date().getUTCFullYear(),x=await env.DB.prepare('INSERT INTO pid_seq(year,last) VALUES(?,1) ON CONFLICT(year) DO UPDATE SET last=last+1 RETURNING last').bind(y).first();return `MW-${y}-${String(x.last).padStart(6,'0')}`}
 // ---------- регистрация ----------
 R['POST /api/register']=async(c)=>{const{r,env}=c;if(!await rl(env,'reg:'+ip(r),8,3600))return E('rate',429);
  const S=await settings(env);if(S.signup_open==='0')return E('signup_closed',403);
  const b=await body(r);if(!b)return E('bad');const un=String(b.username||'').toLowerCase(),pw=String(b.password||'');
  if(!/^[a-z0-9_]{3,20}$/.test(un))return E('username');if(RESERVED.has(un))return E('taken',409);if(pw.length<8||pw.length>100)return E('password');
  let email=null;if(b.email!==undefined&&b.email!==null&&b.email!==''){email=String(b.email).trim().toLowerCase();if(email.length>254||!EMAIL_RE.test(email))return E('email')}
  const disp=clean(b.name||un,20)||un,av=AV.includes(b.avatar)?b.avatar:'globe';
  if(await env.DB.prepare('SELECT 1 x FROM users WHERE username=?').bind(un).first())return E('taken',409);
  const salt=rndHex(16),hash=await pbk(pw,salt);
  try{const pid=await newPid(env);const res=await env.DB.prepare('INSERT INTO users(pid,username,display,avatar,pass_hash,salt,last_seen,created,email) VALUES(?,?,?,?,?,?,?,?,?)').bind(pid,un,disp,av,hash,salt,now(),now(),email).run();
   const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(res.meta.last_row_id).first();return J({token:await mkSession(env,r,u,false),user:me(u)})}
  catch(e){const m=String(e.message);if(/owner_email_reserved|users_email_uq|email/i.test(m)&&/UNIQUE|reserved|email/i.test(m))return E('email_taken',409);if(/username/i.test(m))return E('taken',409);if(/owner_/i.test(m))return E('taken',409);console.error('register',m.slice(0,120));return E('server',500)}};
 // ---------- вход ----------
 R['POST /api/login']=async(c)=>{const{r,env}=c;const ipa=ip(r);if(!await rl(env,'login:'+ipa,20,600))return E('rate',429);
  const b=await body(r);if(!b)return E('bad');const un=String(b.username||'').toLowerCase().slice(0,32),ih=await ipHash(env,ipa),ua=uaOf(r);
  // не «замок на логин»: лимит на пару (логин, IP). Общий счётчик неудач по логину только отсекает НЕЗНАКОМЫЕ IP и истекает сам.
  if(!await rl(env,'loginui:'+un+':'+ih,8,600))return E('rate',429);
  const u=await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(un).first();
  const known=u?!!(await env.DB.prepare('SELECT 1 x FROM login_history WHERE user_id=? AND ok=1 AND ip_hash=? AND created>? LIMIT 1').bind(u.id,ih,now()-30*DAY).first()):false;
  if(await rlPeek(env,'loginf:'+un)>=60&&!known){await loginLog(env,u&&u.id,un,0,'global_cap',ih,ua);return E('rate',429)}
  const h=await pbk(String(b.password||''),u?u.salt:'00'.repeat(16));
  if(!u||!ctEq(h,u.pass_hash)){await rlHit(env,'loginf:'+un,600);await loginLog(env,u&&u.id,un,0,'credentials',ih,ua);return E('credentials',401)}
  if(u.status==='blocked'){await loginLog(env,u.id,un,0,'blocked',ih,ua);   // причину видит только тот, кто ввёл верный пароль
   const l=await env.DB.prepare("SELECT detail,created FROM audit_log WHERE action='user_blocked' AND target_pid=? ORDER BY id DESC LIMIT 1").bind(u.pid).first();let reason='';try{reason=String(JSON.parse(l.detail).reason||'')}catch{}
   return J({error:'blocked',reason,since:l?l.created:null},403)}
  await rlDel(env,'loginui:'+un+':'+ih);
  const S=await settings(env);
  if(needs2fa(u,S)){
   if(!u.email){await loginLog(env,u.id,un,0,'2fa_no_email',ih,ua);return E('twofa_no_email',403)}
   return await startChallenge(env,r,u,ih,ua,b.lang)}
  await loginLog(env,u.id,un,1,null,ih,ua);return J({token:await mkSession(env,r,u,false),user:me(u)})};
 /** создаёт одноразовый код, отправляет на email, возвращает challenge (сеанс НЕ выдаётся) */
 async function startChallenge(env,r,u,ih,ua,lang){
  if(!env.CODE_PEPPER){console.error('2fa: CODE_PEPPER не задан в Secrets');await loginLog(env,u.id,u.username,0,'no_pepper',ih,ua);return E('server_misconfigured',503)}   // без pepper 6-значный хэш подбирается офлайн: fail closed
  if(await rlPeek(env,'2fa_send:'+u.id)>=(+env.TWOFA_SEND_LIMIT||3)){await loginLog(env,u.id,u.username,0,'2fa_send_limit',ih,ua);return E('rate',429)}
  const last=await env.DB.prepare("SELECT created FROM email_codes WHERE user_id=? AND purpose='login' ORDER BY id DESC LIMIT 1").bind(u.id).first();
  if(last&&now()-last.created<(env.TWOFA_COOLDOWN_S!==undefined?+env.TWOFA_COOLDOWN_S:60)*1000)return E('resend_wait',429);
  await env.DB.prepare("UPDATE email_codes SET used=1 WHERE user_id=? AND purpose='login' AND used=0").bind(u.id).run();
  const code=code6(),salt=rndHex(16),secret=rndHex(16),res=await env.DB.prepare("INSERT INTO email_codes(user_id,purpose,code_hash,salt,target,expires,attempts,used,created) VALUES(?,'login',?,?,?,?,0,0,?)").bind(u.id,await codeHash(env,salt,u.id,code),salt,await sha(secret),now()+CODE_TTL,now()).run();
  const id=res.meta.last_row_id;await rlHit(env,'2fa_send:'+u.id,900);
  try{await sendCode(env,u.email,code,lang==='en'?'en':'ru')}
  catch(e){await env.DB.prepare('UPDATE email_codes SET used=1 WHERE id=?').bind(id).run();const k=e instanceof MailError?e.code:'mail_failed';await loginLog(env,u.id,u.username,0,k,ih,ua);return E(k,MSG[k]||503)}
  await loginLog(env,u.id,u.username,0,'2fa_sent',ih,ua);
  return J({twofa:true,challenge:id+'.'+secret,expires_in:CODE_TTL/1000,email:maskEmail(u.email)})}
 const parseCh=s=>{const m=String(s||'').match(/^(\d{1,12})\.([0-9a-f]{32})$/);return m?{id:+m[1],secret:m[2]}:null};
 R['POST /api/login/2fa']=async(c)=>{const{r,env}=c;const ipa=ip(r);if(!await rl(env,'v2ip:'+ipa,30,600))return E('rate',429);
  const b=await body(r);if(!b)return E('bad');const ch=parseCh(b.challenge),code=String(b.code||'');if(!ch||!/^\d{6}$/.test(code))return E('bad');
  const ih=await ipHash(env,ipa),ua=uaOf(r),row=await env.DB.prepare("SELECT * FROM email_codes WHERE id=? AND purpose='login'").bind(ch.id).first();
  if(!row||row.used||!ctEq(await sha(ch.secret),row.target))return E('challenge_invalid',401);
  const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(row.user_id).first();if(!u)return E('challenge_invalid',401);
  if(!await rl(env,'v2u:'+u.id,30,600))return E('rate',429);
  if(row.expires<now()){await env.DB.prepare('UPDATE email_codes SET used=1 WHERE id=?').bind(row.id).run();await loginLog(env,u.id,u.username,0,'2fa_expired',ih,ua);return E('code_expired',410)}
  // атомарно занимаем попытку: параллельные запросы не обходят лимит в 5 попыток
  const t=await env.DB.prepare('UPDATE email_codes SET attempts=attempts+1 WHERE id=? AND used=0 AND attempts<?').bind(row.id,MAX_TRIES).run();
  if(!t.meta.changes){await env.DB.prepare('UPDATE email_codes SET used=1 WHERE id=?').bind(row.id).run();return E('too_many_attempts',429)}
  const ok=ctEq(await codeHash(env,row.salt,u.id,code),row.code_hash);
  if(!ok){const left=MAX_TRIES-(row.attempts+1);if(left<=0)await env.DB.prepare('UPDATE email_codes SET used=1 WHERE id=?').bind(row.id).run();await loginLog(env,u.id,u.username,0,'2fa_bad_code',ih,ua);return J({error:'code_invalid',attempts_left:Math.max(0,left)},401)}
  const used=await env.DB.prepare('UPDATE email_codes SET used=1 WHERE id=? AND used=0').bind(row.id).run();   // одноразовость и защита от replay
  if(!used.meta.changes)return E('challenge_invalid',401);
  if(u.status==='blocked'){await loginLog(env,u.id,u.username,0,'blocked',ih,ua);return E('blocked',403)}
  if(!u.email_verified)await env.DB.prepare('UPDATE users SET email_verified=1 WHERE id=?').bind(u.id).run();   // подтверждение email — только после успешной 2FA
  await loginLog(env,u.id,u.username,1,'2fa',ih,ua);
  if(u.role==='OWNER'||u.role==='ADMIN')await audit(env,u,'login_2fa',u.pid,null,ih);
  return J({token:await mkSession(env,r,u,true),user:me({...u,email_verified:1})})};
 R['POST /api/login/2fa/resend']=async(c)=>{const{r,env}=c;if(!await rl(env,'v2rs:'+ip(r),10,900))return E('rate',429);
  const b=await body(r);const ch=b&&parseCh(b.challenge);if(!ch)return E('bad');
  const row=await env.DB.prepare("SELECT * FROM email_codes WHERE id=? AND purpose='login'").bind(ch.id).first();
  if(!row||!ctEq(await sha(ch.secret),row.target)||row.created<now()-15*60e3)return E('challenge_invalid',401);
  const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(row.user_id).first();if(!u||u.status==='blocked'||!u.email)return E('challenge_invalid',401);
  return await startChallenge(env,r,u,await ipHash(env,ip(r)),uaOf(r),b.lang)};
 // ---------- выход / сеансы ----------
 R['POST /api/logout']=async(c)=>{const th=await sha(c.u.token);await c.env.DB.batch([c.env.DB.prepare('UPDATE devices SET revoked=1 WHERE token_hash=?').bind(th),c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(th)]);return J({ok:1})};
 R['POST /api/logout/all']=async(c)=>{await revokeAll(c.env,c.u.id,'');await kick(c.env,c.u);return J({ok:1})};
 R['GET /api/sessions']=async(c)=>{const th=await sha(c.u.token),rows=(await c.env.DB.prepare('SELECT d.id,d.label,d.created,d.last_active,d.trusted,d.token_hash FROM devices d JOIN sessions s ON s.token_hash=d.token_hash WHERE d.user_id=? AND d.revoked=0 AND s.expires>? ORDER BY d.last_active DESC LIMIT 50').bind(c.u.id,now()).all()).results;
  return J({sessions:rows.map(x=>({id:x.id,label:x.label,created:x.created,last_active:x.last_active,twofa:!!x.trusted,current:x.token_hash===th}))})};
 R['POST /api/sessions/revoke']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const id=+b.id||0,th=await sha(c.u.token);
  const d=await c.env.DB.prepare('SELECT token_hash FROM devices WHERE id=? AND user_id=?').bind(id,c.u.id).first();if(!d)return E('not_found',404);   // чужое устройство = 404 (защита от IDOR)
  await c.env.DB.batch([c.env.DB.prepare('UPDATE devices SET revoked=1 WHERE id=? AND user_id=?').bind(id,c.u.id),c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(d.token_hash)]);return J({ok:1,current:d.token_hash===th})};
 // ---------- пароль / email / удаление ----------
 R['POST /api/password']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'pw:'+c.u.id,5,600))return E('rate',429);
  if(!ctEq(await pbk(String(b.old||''),c.u.salt),c.u.pass_hash))return E('credentials',401);const pw=String(b.new||'');if(pw.length<8||pw.length>100)return E('password');
  const salt=rndHex(16),nh=await pbk(pw,salt);
  // ОДНА транзакция: пароль не менялся параллельно -> новый пароль -> отзыв всех остальных сеансов -> аудит
  try{await c.env.DB.batch([guardStmt(c.env,'(SELECT pass_hash FROM users WHERE id=?)=? AND (SELECT status FROM users WHERE id=?)=?',[c.u.id,c.u.pass_hash,c.u.id,'active']),
   c.env.DB.prepare('UPDATE users SET salt=?,pass_hash=? WHERE id=?').bind(salt,nh,c.u.id),...revokeStmts(c.env,c.u.id,await sha(c.u.token)),auditStmt(c.env,c.u,'password_changed',c.u.pid,null,await ipHash(c.env,ip(c.r)))])}
  catch(e){if(GUARD_FAIL.test(String(e.message)))return E('state_changed',409);throw e}
  await kick(c.env,c.u);return J({ok:1})};
 R['POST /api/account/delete']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'del:'+c.u.id,5,600))return E('rate',429);
  if(!ctEq(await pbk(String(b.password||''),c.u.salt),c.u.pass_hash))return E('credentials',401);
  if(c.u.role==='OWNER'){await audit(c.env,c.u,'owner_delete_denied',c.u.pid,null,await ipHash(c.env,ip(c.r)));return E('owner_protected',403)}
  try{await c.env.DB.prepare('DELETE FROM users WHERE id=?').bind(c.u.id).run()}catch(e){const m=String(e.message);if(/owner_protected/.test(m))return E('owner_protected',403);if(/audit_/.test(m))return E('account_has_audit_history',409);throw e}return J({ok:1})};   // у персонала с записями в audit_log удаление запрещено триггером неизменяемости журнала
 R['POST /api/me/email']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'em:'+c.u.id,5,600))return E('rate',429);
  if(c.u.role==='OWNER')return E('owner_email_locked',403);   // email владельца меняется только вручную в базе: от него зависит 2FA
  if(!ctEq(await pbk(String(b.password||''),c.u.salt),c.u.pass_hash))return E('credentials',401);
  const email=String(b.email||'').trim().toLowerCase();if(email.length>254||!EMAIL_RE.test(email))return E('email');
  try{await c.env.DB.batch([c.env.DB.prepare('UPDATE users SET email=?,email_verified=0 WHERE id=?').bind(email,c.u.id),auditStmt(c.env,c.u,'email_changed',c.u.pid,null,await ipHash(c.env,ip(c.r)))])}catch(e){if(/UNIQUE|reserved|email/i.test(String(e.message)))return E('email_taken',409);throw e}
  return J({ok:1,verified:false})};
}
