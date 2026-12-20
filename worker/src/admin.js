// Mystery World 3.0.1 — роли и панель администратора. ВСЕ проверки прав — здесь, на сервере.
import {RANK,STAFF,rank,ipHash,settings,dropSettingsCache,effRole,effRoles,auditStmt,guardStmt,GUARD_FAIL,revokeStmts,userIs} from './sec.js';
const ROLES=Object.keys(RANK);
export function adminRoutes(R,D){const{J,E,body,rl,now,clean,ip,kick}=D;
 const rowOut=(u,full)=>({id:u.pid,username:u.username,name:u.display,role:u.role,status:u.status,created:u.created,last_seen:u.last_seen,...(full?{email:u.email,email_verified:!!u.email_verified}:{})});
 const byPid=async(env,pid)=>effRole(env,await env.DB.prepare('SELECT * FROM users WHERE pid=?').bind(String(pid||'').toUpperCase()).first());
 /** шлюз: достаточный ранг + для всех ролей персонала сеанс должен быть реально подтверждён 2FA (devices.trusted), а не просто флаг в users */
 const gate=(min)=>c=>{if(rank(c.u)<min)return E('forbidden',403);if(c.u.role!=='USER'&&c.u.dtrusted!==1)return E('twofa_required',401);return null};
 const ih=c=>ipHash(c.env,ip(c.r));
 const confirm=b=>b&&b.confirm===true;
 R['GET /api/admin/users']=async(c)=>{const g=gate(RANK.MODERATOR)(c);if(g)return g;
  const q=clean(c.url.searchParams.get('q'),24).toLowerCase(),lim=Math.min(50,Math.max(1,+c.url.searchParams.get('limit')||20)),esc=q.replace(/[%_\\]/g,'\\$&')+'%';
  const rows=q?(await c.env.DB.prepare("SELECT * FROM users WHERE pid=? OR username LIKE ? ESCAPE '\\' OR lower(display) LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?").bind(q.toUpperCase(),esc,esc,lim).all()).results:(await c.env.DB.prepare('SELECT * FROM users ORDER BY id DESC LIMIT ?').bind(lim).all()).results;
  return J({users:(await effRoles(c.env,rows)).map(u=>rowOut(u,c.u.role==='OWNER'))})};
 R['GET /api/admin/reports']=async(c)=>{const g=gate(RANK.MODERATOR)(c);if(g)return g;
  const st=c.url.searchParams.get('status')==='all'?'all':'open';
  // одинаковые жалобы (тот же автор, объект и текст) показываются одной строкой со счётчиком
  const rows=(await c.env.DB.prepare("SELECT g.id,g.reason,g.created,g.n,a.pid reporter,a.display reporter_name,b.pid target,b.display target_name,b.status target_status,COALESCE(s.status,'new') status FROM (SELECT MAX(id) id,reporter,target,reason,MAX(created) created,COUNT(*) n FROM reports GROUP BY reporter,target,reason) g JOIN users a ON a.id=g.reporter JOIN users b ON b.id=g.target LEFT JOIN report_status s ON s.report_id=g.id ORDER BY g.created DESC LIMIT 100").all()).results;
  return J({reports:st==='all'?rows:rows.filter(x=>x.status==='new'),new_count:rows.filter(x=>x.status==='new').length})};
 R['POST /api/admin/report']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const g=gate(RANK.MODERATOR)(c);if(g)return g;
  if(!await rl(c.env,'adm:'+c.u.id,60,600))return E('rate',429);const id=Math.floor(+b.id)||0,st=b.status;if(!id||!['done','dismissed'].includes(st))return E('bad');
  const r=await c.env.DB.prepare('SELECT reporter,target,reason FROM reports WHERE id=?').bind(id).first();if(!r)return E('not_found',404);
  // статус получают все одинаковые жалобы
  await c.env.DB.prepare("INSERT INTO report_status(report_id,status,by_pid,at) SELECT id,?,?,? FROM reports WHERE reporter=? AND target=? AND reason=? ON CONFLICT(report_id) DO UPDATE SET status=excluded.status,by_pid=excluded.by_pid,at=excluded.at").bind(st,c.u.pid,Date.now(),r.reporter,r.target,r.reason).run();
  return J({ok:1})};
 R['GET /api/admin/stats']=async(c)=>{const g=gate(RANK.ADMIN)(c);if(g)return g;
  const n=async q=>(await c.env.DB.prepare(q).first()).n,by=(await c.env.DB.prepare('SELECT role,COUNT(*) n FROM users GROUP BY role').all()).results;
  return J({users:await n('SELECT COUNT(*) n FROM users'),blocked:await n("SELECT COUNT(*) n FROM users WHERE status='blocked'"),roles:Object.fromEntries(by.map(x=>[x.role,x.n]))})};
 const baseOf=r=>r==='SENIOR_MODERATOR'?'MODERATOR':r;
 /** условие «исполнитель сейчас действительно имеет эту роль и активен» (перепроверяется ВНУТРИ транзакции) */
 const actorIs=u=>{const c=userIs(u.id,baseOf(u.role));let sql=c.sql;const args=[...c.args];if(u.role==='SENIOR_MODERATOR'){sql+=' AND EXISTS(SELECT 1 FROM role_senior WHERE user_id=?)';args.push(u.id)}return{sql,args}};
 const GUARD_ERR=e=>GUARD_FAIL.test(String(e&&e.message));
 async function setBlock(c,block){const b=await body(c.r);if(!b)return E('bad');const g=gate(RANK.MODERATOR)(c);if(g)return g;
  if(!await rl(c.env,'adm:'+c.u.id,60,600))return E('rate',429);
  const t=await byPid(c.env,b.id);if(!t)return E('not_found',404);
  if(t.id===c.u.id)return E('forbidden',403);
  if(t.role==='OWNER')return E('owner_protected',403);
  if(rank(t)>=rank(c.u))return E('forbidden',403);                        // нельзя трогать равных и старших
  if(t.role!=='USER'&&rank(c.u)<RANK.ADMIN)return E('forbidden',403);     // персонал блокирует только ADMIN+
  if(block&&!confirm(b))return E('confirm_required',409);
  if((t.status==='blocked')===block)return J({ok:1,unchanged:true});       // ничего не меняется -> ни отзыва, ни дублирующей записи аудита
  // ОДНА транзакция: проверка полномочий + статус + отзыв сеансов + запись аудита. Любая ошибка откатывает всё.
  const A=actorIs(c.u),T=userIs(t.id,baseOf(t.role),t.status);
  const st=[guardStmt(c.env,`${A.sql} AND ${T.sql}`,[...A.args,...T.args]),
   c.env.DB.prepare("UPDATE users SET status=? WHERE id=? AND role<>'OWNER'").bind(block?'blocked':'active',t.id),
   ...(block?revokeStmts(c.env,t.id):[]),
   auditStmt(c.env,c.u,block?'user_blocked':'user_unblocked',t.pid,{reason:clean(b.reason,100)},await ih(c))];
  try{await c.env.DB.batch(st)}catch(e){if(GUARD_ERR(e))return E('state_changed',409);if(/owner_/.test(String(e.message)))return E('owner_protected',403);throw e}
  if(block)await kick(c.env,t);return J({ok:1})}
 R['POST /api/admin/block']=c=>setBlock(c,true);
 R['POST /api/admin/unblock']=c=>setBlock(c,false);
 R['POST /api/admin/role']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const g=gate(RANK.ADMIN)(c);if(g)return g;
  if(!await rl(c.env,'adm:'+c.u.id,60,600))return E('rate',429);
  const role=String(b.role||'');if(!ROLES.includes(role))return E('role');
  if(role==='OWNER')return E('owner_role_immutable',403);                  // OWNER через API не выдаётся никому и никем
  const t=await byPid(c.env,b.id);if(!t)return E('not_found',404);
  if(t.id===c.u.id)return E('forbidden',403);                              // самоназначение запрещено
  if(t.role==='OWNER')return E('owner_protected',403);
  if(rank(t)>=rank(c.u))return E('forbidden',403);                         // нельзя менять роль равным и старшим
  if(RANK[role]>=rank(c.u))return E('forbidden',403);                      // нельзя назначить роль не ниже своей (ADMIN назначает только OWNER)
  if(!confirm(b))return E('confirm_required',409);
  if(t.role===role)return J({ok:1,role,unchanged:true});                   // идемпотентно: без отзыва сеансов и без дублирующей записи аудита
  if(STAFF.includes(role)&&!t.email)return E('target_needs_email',409);   // персоналу нужна 2FA по email: без адреса человек не сможет войти
  const base=baseOf(role);   // в users.role пишется только значение, разрешённое CHECK из 0005; «старший» статус — строка role_senior (0007)
  // ОДНА транзакция (D1 batch): проверка полномочий -> смена роли -> senior-флаг -> отзыв сеансов цели -> аудит. Любая ошибка = откат всего.
  const A=actorIs(c.u),T=userIs(t.id,baseOf(t.role),t.status);let sql=`${A.sql} AND ${T.sql}`;const args=[...A.args,...T.args];
  if(t.role==='SENIOR_MODERATOR'){sql+=' AND EXISTS(SELECT 1 FROM role_senior WHERE user_id=?)';args.push(t.id)}
  if(STAFF.includes(role)){sql+=' AND (SELECT email FROM users WHERE id=?) IS NOT NULL';args.push(t.id)}
  const st=[guardStmt(c.env,sql,args),c.env.DB.prepare("UPDATE users SET role=? WHERE id=? AND role<>'OWNER'").bind(base,t.id)];
  if(role==='SENIOR_MODERATOR')st.push(c.env.DB.prepare('INSERT OR IGNORE INTO role_senior(user_id,granted_by,created) VALUES(?,?,?)').bind(t.id,c.u.pid,now()));
  else if(t.role==='SENIOR_MODERATOR')st.push(c.env.DB.prepare('DELETE FROM role_senior WHERE user_id=?').bind(t.id));
  st.push(...revokeStmts(c.env,t.id),auditStmt(c.env,c.u,'role_changed',t.pid,{from:t.role,to:role},await ih(c)));
  try{await c.env.DB.batch(st)}
  catch(e){const m=String(e.message);if(GUARD_ERR(e))return E('state_changed',409);if(/CHECK|no such table: role_senior/i.test(m))return E('role_not_supported_by_schema',409);if(/senior_needs_moderator/.test(m))return E('forbidden',403);if(/owner_/.test(m))return E('owner_protected',403);throw e}
  await kick(c.env,t);return J({ok:1,role})};
 R['GET /api/admin/audit']=async(c)=>{const g=gate(RANK.OWNER)(c);if(g)return g;
  const lim=Math.min(100,Math.max(1,+c.url.searchParams.get('limit')||50)),before=+c.url.searchParams.get('before')||9e15;
  const rows=(await c.env.DB.prepare('SELECT id,actor_pid,action,target_pid,detail,created FROM audit_log WHERE id<? ORDER BY id DESC LIMIT ?').bind(before,lim).all()).results;return J({log:rows})};
 R['GET /api/admin/settings']=async(c)=>{const g=gate(RANK.OWNER)(c);if(g)return g;return J({settings:await settings(c.env,true)})};
 R['PUT /api/admin/settings']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const g=gate(RANK.OWNER)(c);if(g)return g;
  if(!confirm(b))return E('confirm_required',409);const KEYS=['twofa_all','twofa_staff','signup_open'],ch=[];
  for(const[k,v]of Object.entries(b.settings||{})){if(!KEYS.includes(k)||!['0','1'].includes(String(v)))return E('setting');ch.push([k,String(v)])}
  if(!ch.length)return E('bad');
  if(ch.some(([k,v])=>k==='twofa_staff'&&v==='0'))return E('twofa_staff_cannot_be_disabled',403);   // 2FA персонала отключить нельзя
  const A=actorIs(c.u);const st=[guardStmt(c.env,A.sql,A.args),...ch.map(([k,v])=>c.env.DB.prepare('INSERT INTO app_settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated').bind(k,v,now())),auditStmt(c.env,c.u,'settings_changed',null,Object.fromEntries(ch),await ih(c))];
  try{await c.env.DB.batch(st)}catch(e){if(GUARD_ERR(e))return E('state_changed',409);throw e}
  dropSettingsCache();return J({ok:1})};
}
