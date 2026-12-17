// Mystery World 3.0.1 — общие функции безопасности (без побочных эффектов при импорте)
export const enc=new TextEncoder();
export const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
export const unhex=h=>new Uint8Array(h.match(/../g).map(x=>parseInt(x,16)));
export const rndHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
/** сравнение строк за время, не зависящее от места первого различия */
export function ctEq(a,b){a=String(a);b=String(b);let d=a.length^b.length;const n=Math.max(a.length,b.length);for(let i=0;i<n;i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0}
/** криптостойкий 6-значный код без смещения (rejection sampling) */
export function code6(){const a=new Uint32Array(1);for(;;){crypto.getRandomValues(a);if(a[0]<4294000000)return String(a[0]%1000000).padStart(6,'0')}}
/** HMAC-SHA256(ключ=pepper из секрета, данные) — pepper необязателен, но рекомендован (CODE_PEPPER в Cloudflare Secrets) */
export async function hmac(key,data){const k=await crypto.subtle.importKey('raw',enc.encode(key||'mw-no-pepper'),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(data)))}
export const codeHash=(env,salt,uid,code)=>hmac(env.CODE_PEPPER||'',salt+':'+uid+':'+code);
export const ipHash=async(env,ip)=>(await hmac(env.IP_PEPPER||'','ip:'+ip)).slice(0,32);
// ---- роли ----
export const RANK={OWNER:100,ADMIN:80,SENIOR_MODERATOR:60,MODERATOR:40,USER:0};
export const STAFF=['ADMIN','SENIOR_MODERATOR','MODERATOR'];
export const rank=u=>RANK[u&&u.role]??0;
/** 0007: SENIOR_MODERATOR = users.role 'MODERATOR' + строка в role_senior. Если таблицы нет (0007 не применена) — просто MODERATOR. */
export async function effRole(env,u){if(u&&u.role==='MODERATOR'){try{if(await env.DB.prepare('SELECT 1 x FROM role_senior WHERE user_id=?').bind(u.id).first())return{...u,role:'SENIOR_MODERATOR'}}catch{}}return u}
export async function effRoles(env,list){const ids=list.filter(u=>u.role==='MODERATOR').map(u=>u.id);if(!ids.length)return list;let S=new Set();
 try{S=new Set((await env.DB.prepare(`SELECT user_id FROM role_senior WHERE user_id IN (${ids.map(()=>'?').join(',')})`).bind(...ids).all()).results.map(x=>x.user_id))}catch{}
 return list.map(u=>S.has(u.id)?{...u,role:'SENIOR_MODERATOR'}:u)}
// ---- настройки безопасности (app_settings), кэш 10 с на изолят ----
let cache=null,cacheAt=0;
export async function settings(env,force){const t=Date.now();if(!force&&cache&&t-cacheAt<10000)return cache;
 const o={twofa_all:'0',twofa_staff:'1',signup_open:'1'};
 try{for(const r of(await env.DB.prepare('SELECT key,value FROM app_settings').all()).results)o[r.key]=r.value}catch{}
 cache=o;cacheAt=t;return o}
export const dropSettingsCache=()=>{cache=null};
/** нужна ли пользователю 2FA. OWNER и персонал — без исключений (fail closed). «Для всех» — только если у пользователя есть email. */
export function needs2fa(u,S){if(u.role==='OWNER'||u.twofa_required==1)return true;
 if(STAFF.includes(u.role)&&S.twofa_staff==='1')return true;
 if(S.twofa_all==='1'&&u.email)return true;return false}
// ---- лимиты поверх таблицы rate ----
export async function rlPeek(env,key){const r=await env.DB.prepare('SELECT n,reset FROM rate WHERE k=?').bind(key).first();return r&&r.reset>Date.now()?r.n:0}
export async function rlHit(env,key,win){const t=Date.now(),r=await env.DB.prepare('SELECT n,reset FROM rate WHERE k=?').bind(key).first();
 if(!r||r.reset<t)await env.DB.prepare('INSERT OR REPLACE INTO rate(k,n,reset) VALUES(?,1,?)').bind(key,t+win*1000).run();else await env.DB.prepare('UPDATE rate SET n=n+1 WHERE k=?').bind(key).run()}
export const rlDel=(env,key)=>env.DB.prepare('DELETE FROM rate WHERE k=?').bind(key).run();
// ---- журнал ----
export const auditStmt=(env,actor,action,target,detail,ipH)=>env.DB.prepare('INSERT INTO audit_log(actor_id,actor_pid,action,target_pid,detail,ip_hash,created) VALUES(?,?,?,?,?,?,?)').bind(actor?actor.id:null,actor?actor.pid:null,action,target||null,detail?JSON.stringify(detail).slice(0,500):null,ipH||null,Date.now());
export const audit=(env,actor,action,target,detail,ipH)=>auditStmt(env,actor,action,target,detail,ipH).run();
// ---- атомарные операции: всё одним D1 batch (транзакция); любая ошибка откатывает ВСЕ изменения ----
/** Первая инструкция batch. Если условие ложно — SQLite бросает «malformed JSON», batch откатывается целиком (проверка полномочий внутри транзакции, без окна между проверкой и записью). */
export const guardStmt=(env,cond,args)=>env.DB.prepare(`SELECT json(CASE WHEN (${cond}) THEN '1' ELSE 'x' END) g`).bind(...args);
export const GUARD_FAIL=/malformed JSON/i;
export const revokeStmts=(env,uid,exceptHash='')=>[env.DB.prepare('UPDATE devices SET revoked=1 WHERE user_id=? AND token_hash<>?').bind(uid,exceptHash),env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(uid,exceptHash)];
/** условие «пользователь id сейчас имеет базовую роль role и статус active» */
export const userIs=(id,role,status='active')=>({sql:'(SELECT role FROM users WHERE id=?)=? AND (SELECT status FROM users WHERE id=?)=?',args:[id,role,id,status]});
export async function loginLog(env,uid,login,ok,reason,ipH,ua){
 await env.DB.prepare('INSERT INTO login_history(user_id,login,ok,reason,ip_hash,ua,created) VALUES(?,?,?,?,?,?,?)').bind(uid||null,String(login||'').slice(0,32),ok?1:0,reason||null,ipH||null,String(ua||'').slice(0,120),Date.now()).run()}
export const maskEmail=e=>{if(!e)return null;const[a,b]=String(e).split('@');return (a||'').slice(0,1)+'***@'+(b||'')};
