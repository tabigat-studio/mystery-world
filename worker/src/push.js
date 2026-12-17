import {hooks} from './devhooks.js';
/* Web Push без внешних сервисов: VAPID + пустой push; текст показывает Service Worker. */
export const SLOT_DEFAULT=[600,900,1140];
const WINDOW=44,MAXSEND=40,b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const enc=s=>new TextEncoder().encode(s);
export function tzOk(tz){try{new Intl.DateTimeFormat('en-US',{timeZone:tz});return typeof tz==='string'&&tz.length<=64}catch{return false}}
/* местные дата и минуты суток в часовом поясе (учитывает летнее/зимнее время) */
export function localParts(tz,t){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
 return{date:`${p.year}-${p.month}-${p.day}`,min:(+p.hour%24)*60+ +p.minute}}
export function dueSlots(sub,t){const times=String(sub.times).split(',').map(Number),lp=localParts(sub.tz,t),out=[];
 times.forEach((m,i)=>{const d=lp.min-m;if(d>=0&&d<=WINDOW)out.push({slot:i,key:`${lp.date}#${i}`})});return out}
export function cleanTimes(a){if(!Array.isArray(a)||a.length!==3)return null;const r=a.map(v=>Math.round(+v/15)*15);if(r.some(v=>!(v>=0&&v<=1425)))return null;return r}
let keyC=null;
async function signKey(env){if(keyC)return keyC;keyC=await crypto.subtle.importKey('jwk',JSON.parse(env.VAPID_PRIVATE),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);return keyC}
export async function vapidHeaders(env,endpoint,t=Date.now()){const aud=new URL(endpoint).origin,h=b64u(enc(JSON.stringify({typ:'JWT',alg:'ES256'}))),
 p=b64u(enc(JSON.stringify({aud,exp:Math.floor(t/1000)+12*3600,sub:env.VAPID_SUB||'https://tabigat-studio.github.io/mystery-world/'}))),
 sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},await signKey(env),enc(h+'.'+p));
 return{Authorization:`vapid t=${h}.${p}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`,TTL:'3600',Urgency:'normal','Content-Length':'0'}}
const endpointOk=(env,e)=>{if(typeof e!=='string'||e.length>600)return false;try{const u=new URL(e);return u.protocol==='https:'||(hooks.allowLoopbackPush&&u.hostname==='127.0.0.1')}catch{return false}};
export function pushRoutes(R,{J,E,body,rl,now}){
 const ready=env=>!!(env.VAPID_PUBLIC&&env.VAPID_PRIVATE);
 R['GET /api/push/key']=async c=>J({enabled:ready(c.env),key:c.env.VAPID_PUBLIC||null});
 R['POST /api/push/subscribe']=async c=>{if(!ready(c.env))return E('push_off',503);const b=await body(c.r);if(!b)return E('bad');
  if(!endpointOk(c.env,b.endpoint)||!tzOk(b.tz))return E('bad');const times=cleanTimes(b.times||SLOT_DEFAULT);if(!times)return E('bad');
  const ip=c.r.headers.get('cf-connecting-ip')||'x';if(!await rl(c.env,'ps:'+ip,40,3600))return E('rate',429);
  const lang=['ru','de','en','it','fr'].includes(b.lang)?b.lang:'ru',t=now();
  await c.env.DB.prepare('INSERT INTO push_subs(endpoint,tz,times,sound,lang,enabled,fails,created,updated) VALUES(?,?,?,?,?,1,0,?,?) ON CONFLICT(endpoint) DO UPDATE SET tz=excluded.tz,times=excluded.times,sound=excluded.sound,lang=excluded.lang,enabled=1,fails=0,updated=excluded.updated').bind(b.endpoint,b.tz,times.join(','),b.sound===false?0:1,lang,t,t).run();
  return J({ok:1,times})};
 R['POST /api/push/unsubscribe']=async c=>{const b=await body(c.r);if(!b||typeof b.endpoint!=='string')return E('bad');await c.env.DB.prepare('DELETE FROM push_subs WHERE endpoint=?').bind(b.endpoint).run();return J({ok:1})}}
/* вызывается по cron каждые 15 минут */
export async function pushRun(env,t=Date.now(),send=null){if(!(env.VAPID_PUBLIC&&env.VAPID_PRIVATE))return{skipped:'no_keys'};
 const subs=(await env.DB.prepare('SELECT id,endpoint,tz,times FROM push_subs WHERE enabled=1 LIMIT 5000').all()).results,cand=[];
 for(const s of subs){let d;try{d=dueSlots(s,t)}catch{continue}for(const x of d)cand.push({s,key:x.key})}
 await env.DB.prepare('DELETE FROM push_sent WHERE t<?').bind(t-3*864e5).run();
 const take=cand.slice(0,MAXSEND);if(!take.length)return{subs:subs.length,due:0,attempted:0,sent:0,removed:0,retry:0};
 /* отметка «отправлено» ставится ДО отправки: два пересекающихся запуска не пошлют дважды */
 const rs=await env.DB.batch(take.map(c=>env.DB.prepare('INSERT OR IGNORE INTO push_sent(sub_id,k,t) VALUES(?,?,?)').bind(c.s.id,c.key,t)));
 const todo=take.filter((_,i)=>rs[i].meta.changes===1),f=send||((u,o)=>fetch(u,o));let ok=0,gone=[],retry=[];
 await Promise.all(todo.map(async c=>{try{const r=await f(c.s.endpoint,{method:'POST',headers:await vapidHeaders(env,c.s.endpoint,t)});
  if(r.status>=200&&r.status<300)ok++;else if(r.status===404||r.status===410)gone.push(c.s.id);else retry.push(c)}catch{retry.push(c)}}));
 const st=[];for(const id of gone)st.push(env.DB.prepare('DELETE FROM push_subs WHERE id=?').bind(id));
 for(const c of retry){st.push(env.DB.prepare('DELETE FROM push_sent WHERE sub_id=? AND k=?').bind(c.s.id,c.key));st.push(env.DB.prepare('UPDATE push_subs SET fails=fails+1 WHERE id=?').bind(c.s.id))}
 st.push(env.DB.prepare('DELETE FROM push_subs WHERE fails>=10'));if(st.length)await env.DB.batch(st);
 return{subs:subs.length,due:cand.length,attempted:todo.length,sent:ok,removed:gone.length,retry:retry.length,deferred:cand.length-take.length}}
