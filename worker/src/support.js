// Mystery World 3.1 — Contact Admin (требует миграцию 0010). Права проверяются ТОЛЬКО здесь, на сервере.
// Игрок: POST /api/support/tickets, GET /api/support/tickets, GET /api/support/ticket?id=, POST /api/support/reply, GET|PUT /api/support/prefs
// Персонал (MODERATOR+, 2FA-сеанс): GET /api/admin/support, GET /api/admin/support/ticket?id=, POST /api/admin/support/reply, POST /api/admin/support/status
import {RANK,rank} from './sec.js';
import {sendMail} from './mail.js';
import {badText} from './moderation.js';
export const CATS=['tech','bug','account','idea','report','question','other'];
export const STAT=['new','progress','waiting','resolved','closed'];
const NAME={new:'New',progress:'In Progress',waiting:'Waiting for User',resolved:'Resolved',closed:'Closed'};
const ADMIN_TO=env=>String(env.ADMIN_EMAIL||'tabigatstudio@gmail.com').trim();
export const tno=id=>'MW-T'+String(id).padStart(6,'0');
const MAX_TRIES=6,BACKOFF=[0,2,10,30,120,360];
const strip=(v,n)=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g,'').trim().slice(0,n);
async function fp(t){const b=new TextEncoder().encode(t),h=await crypto.subtle.digest('SHA-256',b);return[...new Uint8Array(h)].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('')}
/** положить письмо в очередь и сразу попытаться отправить; при сбое остаётся pending и уходит повтором по cron. Сообщение в игре сохраняется в любом случае. */
export async function queueMail(env,t,{ticket,msg,to,kind,subject,body}){
 const r=await env.DB.prepare('INSERT INTO support_outbox(ticket_id,message_id,to_email,to_kind,subject,body,created) VALUES(?,?,?,?,?,?,?)').bind(ticket,msg||null,to,kind,subject,body,t).run();
 const id=r.meta.last_row_id;try{await trySend(env,id,Date.now())}catch(e){console.error('support mail',e&&e.message)}return id}
export async function trySend(env,id,t){
 const row=await env.DB.prepare("SELECT * FROM support_outbox WHERE id=? AND state='pending'").bind(id).first();if(!row)return;
 try{await sendMail(env,row.to_email,row.subject,row.body);await env.DB.prepare("UPDATE support_outbox SET state='sent',sent=?,attempts=attempts+1,error=NULL WHERE id=?").bind(t,id).run()}
 catch(e){const n=row.attempts+1,code=String(e&&(e.code||e.message)||'mail_failed').slice(0,60),final=n>=MAX_TRIES||code==='mail_not_configured'&&n>=2;
  await env.DB.prepare('UPDATE support_outbox SET state=?,attempts=?,next_try=?,error=? WHERE id=?').bind(final?'failed':'pending',n,t+(BACKOFF[Math.min(n,BACKOFF.length-1)]||360)*60000,code,id).run()}}
export async function supportRetry(env){const t=Date.now();
 const rows=(await env.DB.prepare("SELECT id FROM support_outbox WHERE state='pending' AND next_try<=? ORDER BY id LIMIT 10").bind(t).all()).results||[];
 for(const r of rows)await trySend(env,r.id,t)}
export function supportRoutes(R,D){const{J,E,rl,now}=D;
 const rb=async r=>{try{const x=await r.text();if(x.length>12000)return null;return JSON.parse(x||'{}')}catch{return null}};
 const staff=c=>rank(c.u)>=RANK.MODERATOR&&(c.u.role==='USER'||c.u.dtrusted===1);
 const gate=c=>rank(c.u)<RANK.MODERATOR?E('forbidden',403):(c.u.role!=='USER'&&c.u.dtrusted!==1?E('twofa_required',401):null);
 const idOf=c=>Math.floor(+c.url.searchParams.get('id'))||0;
 const who=u=>(u.display||u.username||'?')+' ('+u.pid+')';
 const tOut=t=>({id:t.id,no:tno(t.id),category:t.category,subject:t.subject,status:t.status,created:t.created,updated:t.updated,unread:t.unread_user?1:0});
 async function msgs(env,id){return((await env.DB.prepare('SELECT id,author,body,created FROM support_messages WHERE ticket_id=? ORDER BY id LIMIT 300').bind(id).all()).results)}
 const adminBody=(t,u,msg,head)=>head+'\nОбращение: '+tno(t.id)+'\nПользователь: '+who(u)+'\nEmail: '+(u.email&&u.email_verified?u.email:'не подтверждён')+'\nКатегория: '+t.category+'\nТема: '+t.subject+'\nСтатус: '+NAME[t.status]+'\nВремя: '+new Date(msg.created).toISOString()+'\n\n'+msg.body+'\n\n— Ответить: админ-панель Mystery World → «Обращения».';
 async function emailPref(env,uid){const p=await env.DB.prepare('SELECT email_on FROM support_prefs WHERE user_id=?').bind(uid).first();return!p||p.email_on===1}
 async function notifyUser(env,t,u,subject,text){ // письмо игроку: только подтверждённый email и если не отключено
  if(!u.email||!u.email_verified||!await emailPref(env,u.id))return;
  await queueMail(env,Date.now(),{ticket:t.id,to:u.email,kind:'user',subject,body:text+'\n\nОбращение '+tno(t.id)+'. Ответить можно в игре: Настройки → Связаться с администратором. Это письмо не содержит паролей; не отвечайте на него.'})}
 // ---------- игрок ----------
 R['POST /api/support/tickets']=async(c)=>{if(!await rl(c.env,'sp:'+c.u.id,5,3600))return E('rate',429);
  const b=await rb(c.r);if(!b)return E('bad');const cat=String(b.category||''),sub=strip(b.subject,120),text=strip(b.message,4000);
  if(!CATS.includes(cat)||sub.length<3||text.length<10)return E('bad');
  if(badText(sub)||badText(text))return E('inappropriate',422);
  const t=now(),f=await fp(c.u.id+'|'+sub+'|'+text),dup=await c.env.DB.prepare('SELECT id FROM support_tickets WHERE user_id=? AND fp=? AND created>?').bind(c.u.id,f,t-600000).first();
  if(dup)return J({ok:1,id:dup.id,no:tno(dup.id),duplicate:1});
  const open=await c.env.DB.prepare("SELECT COUNT(*) n FROM support_tickets WHERE user_id=? AND status NOT IN('resolved','closed')").bind(c.u.id).first();if(open.n>=10)return E('too_many_open',429);
  const r=await c.env.DB.prepare('INSERT INTO support_tickets(user_id,category,subject,created,updated,fp) VALUES(?,?,?,?,?,?)').bind(c.u.id,cat,sub,t,t,f).run(),id=r.meta.last_row_id;
  const m=await c.env.DB.prepare("INSERT INTO support_messages(ticket_id,author,author_id,body,created) VALUES(?,'user',?,?,?)").bind(id,c.u.id,text,t).run();
  const tk={id,category:cat,subject:sub,status:'new'};
  try{await queueMail(c.env,t,{ticket:id,msg:m.meta.last_row_id,to:ADMIN_TO(c.env),kind:'admin',subject:'[Mystery World] '+tno(id)+' · '+sub,body:adminBody(tk,c.u,{created:t,body:text},'Новое обращение')})}catch(e){console.error(e&&e.message)}
  return J({ok:1,id,no:tno(id)})};
 R['GET /api/support/tickets']=async(c)=>{if(!await rl(c.env,'spl:'+c.u.id,120,600))return E('rate',429);
  const rows=(await c.env.DB.prepare('SELECT * FROM support_tickets WHERE user_id=? ORDER BY updated DESC LIMIT 50').bind(c.u.id).all()).results;
  const pr=await c.env.DB.prepare('SELECT email_on FROM support_prefs WHERE user_id=?').bind(c.u.id).first();
  return J({tickets:rows.map(tOut),unread:rows.filter(x=>x.unread_user).length,email_on:!pr||pr.email_on===1,email_verified:!!c.u.email_verified})};
 R['GET /api/support/ticket']=async(c)=>{if(!await rl(c.env,'spl:'+c.u.id,120,600))return E('rate',429);
  const id=idOf(c),t=await c.env.DB.prepare('SELECT * FROM support_tickets WHERE id=? AND user_id=?').bind(id,c.u.id).first();if(!t)return E('not_found',404);   // чужой id неотличим от несуществующего
  if(t.unread_user)await c.env.DB.prepare('UPDATE support_tickets SET unread_user=0 WHERE id=?').bind(id).run();
  return J({ticket:{...tOut(t),unread:0},messages:await msgs(c.env,id)})};
 R['POST /api/support/reply']=async(c)=>{if(!await rl(c.env,'spr:'+c.u.id,20,3600))return E('rate',429);
  const b=await rb(c.r);if(!b)return E('bad');const id=Math.floor(+b.id)||0,text=strip(b.message,4000);if(text.length<2)return E('bad');if(badText(text))return E('inappropriate',422);
  const t0=await c.env.DB.prepare('SELECT * FROM support_tickets WHERE id=? AND user_id=?').bind(id,c.u.id).first();if(!t0)return E('not_found',404);
  if(t0.status==='closed')return E('closed',409);
  const n=await c.env.DB.prepare('SELECT COUNT(*) n FROM support_messages WHERE ticket_id=?').bind(id).first();if(n.n>=200)return E('too_long',409);
  const last=await c.env.DB.prepare("SELECT body FROM support_messages WHERE ticket_id=? AND author='user' ORDER BY id DESC LIMIT 1").bind(id).first();if(last&&last.body===text)return J({ok:1,duplicate:1});
  const t=now(),m=await c.env.DB.prepare("INSERT INTO support_messages(ticket_id,author,author_id,body,created) VALUES(?,'user',?,?,?)").bind(id,c.u.id,text,t).run();
  const st=t0.status==='waiting'||t0.status==='resolved'?'progress':t0.status;
  await c.env.DB.prepare('UPDATE support_tickets SET status=?,updated=?,unread_admin=1 WHERE id=?').bind(st,t,id).run();
  try{await queueMail(c.env,t,{ticket:id,msg:m.meta.last_row_id,to:ADMIN_TO(c.env),kind:'admin',subject:'[Mystery World] '+tno(id)+' · '+t0.subject,body:adminBody({...t0,status:st},c.u,{created:t,body:text},'Новое сообщение игрока')})}catch(e){console.error(e&&e.message)}
  return J({ok:1})};
 R['GET /api/support/prefs']=async(c)=>{const p=await c.env.DB.prepare('SELECT email_on FROM support_prefs WHERE user_id=?').bind(c.u.id).first();return J({email_on:!p||p.email_on===1,email_verified:!!c.u.email_verified})};
 R['PUT /api/support/prefs']=async(c)=>{if(!await rl(c.env,'spp:'+c.u.id,20,600))return E('rate',429);const b=await rb(c.r);if(!b||typeof b.email_on!=='boolean')return E('bad');
  await c.env.DB.prepare('INSERT INTO support_prefs(user_id,email_on) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET email_on=excluded.email_on').bind(c.u.id,b.email_on?1:0).run();return J({ok:1,email_on:b.email_on})};
 // ---------- персонал ----------
 R['GET /api/admin/support']=async(c)=>{const g=gate(c);if(g)return g;
  const q=strip(c.url.searchParams.get('q'),30),st=c.url.searchParams.get('status')||'',cat=c.url.searchParams.get('category')||'',w=[],a=[];
  if(STAT.includes(st)){w.push('t.status=?');a.push(st)}if(CATS.includes(cat)){w.push('t.category=?');a.push(cat)}
  if(q){const num=q.replace(/^mw-t/i,'').replace(/\D/g,'');const e=q.replace(/[%_\\]/g,'\\$&')+'%';w.push("(t.id=? OR u.pid=? OR u.username LIKE ? ESCAPE '\\' OR lower(u.display) LIKE ? ESCAPE '\\')");a.push(+num||0,q.toUpperCase(),e.toLowerCase(),e.toLowerCase())}
  const rows=(await c.env.DB.prepare('SELECT t.*,u.pid,u.display,u.username,(SELECT state FROM support_outbox o WHERE o.ticket_id=t.id AND o.to_kind=\'admin\' ORDER BY o.id DESC LIMIT 1) mail FROM support_tickets t JOIN users u ON u.id=t.user_id'+(w.length?' WHERE '+w.join(' AND '):'')+' ORDER BY t.unread_admin DESC,t.updated DESC LIMIT 60').bind(...a).all()).results;
  return J({tickets:rows.map(x=>({...tOut(x),user:x.display,pid:x.pid,unread:x.unread_admin?1:0,mail:x.mail||null}))})};
 R['GET /api/admin/support/ticket']=async(c)=>{const g=gate(c);if(g)return g;
  const id=idOf(c),t=await c.env.DB.prepare('SELECT t.*,u.pid,u.display,u.email,u.email_verified FROM support_tickets t JOIN users u ON u.id=t.user_id WHERE t.id=?').bind(id).first();if(!t)return E('not_found',404);
  if(t.unread_admin)await c.env.DB.prepare('UPDATE support_tickets SET unread_admin=0 WHERE id=?').bind(id).run();
  const ob=(await c.env.DB.prepare('SELECT id,to_kind,state,attempts,error,created,sent FROM support_outbox WHERE ticket_id=? ORDER BY id DESC LIMIT 20').bind(id).all()).results;
  return J({ticket:{...tOut(t),user:t.display,pid:t.pid,email:t.email_verified?t.email:null},messages:await msgs(c.env,id),mail:ob})};
 async function setStatus(env,t0,st,u,admin){const t=now();await env.DB.prepare('UPDATE support_tickets SET status=?,updated=?,unread_user=1 WHERE id=?').bind(st,t,t0.id).run();
  await env.DB.prepare("INSERT INTO support_messages(ticket_id,author,author_id,body,created) VALUES(?,'system',?,?,?)").bind(t0.id,admin.id,'Статус изменён: '+NAME[st],t).run();
  try{await notifyUser(env,t0,u,'[Mystery World] Статус обращения '+tno(t0.id)+': '+NAME[st],'Статус вашего обращения изменён: '+NAME[st]+'.')}catch(e){console.error(e&&e.message)}}
 R['POST /api/admin/support/reply']=async(c)=>{const g=gate(c);if(g)return g;if(!await rl(c.env,'spa:'+c.u.id,120,3600))return E('rate',429);
  const b=await rb(c.r);if(!b)return E('bad');const id=Math.floor(+b.id)||0,text=strip(b.message,4000),st=b.status;if(text.length<1||(st!==undefined&&!STAT.includes(st)))return E('bad');
  const t0=await c.env.DB.prepare('SELECT * FROM support_tickets WHERE id=?').bind(id).first();if(!t0)return E('not_found',404);
  const u=await c.env.DB.prepare('SELECT * FROM users WHERE id=?').bind(t0.user_id).first();
  const t=now(),ns=st||(t0.status==='new'||t0.status==='progress'?'waiting':t0.status),m=await c.env.DB.prepare("INSERT INTO support_messages(ticket_id,author,author_id,body,created) VALUES(?,'admin',?,?,?)").bind(id,c.u.id,text,t).run();
  await c.env.DB.prepare('UPDATE support_tickets SET status=?,updated=?,unread_user=1,unread_admin=0 WHERE id=?').bind(ns,t,id).run();
  try{await notifyUser(c.env,t0,u,'[Mystery World] Ответ администрации · '+tno(id),'Ответ администрации Mystery World:\n\n'+text)}catch(e){console.error(e&&e.message)}
  return J({ok:1,status:ns})};
 R['POST /api/admin/support/status']=async(c)=>{const g=gate(c);if(g)return g;if(!await rl(c.env,'spa:'+c.u.id,120,3600))return E('rate',429);
  const b=await rb(c.r);if(!b)return E('bad');const id=Math.floor(+b.id)||0;if(!STAT.includes(b.status))return E('bad');
  const t0=await c.env.DB.prepare('SELECT * FROM support_tickets WHERE id=?').bind(id).first();if(!t0)return E('not_found',404);if(t0.status===b.status)return J({ok:1,same:1});
  const u=await c.env.DB.prepare('SELECT * FROM users WHERE id=?').bind(t0.user_id).first();await setStatus(c.env,t0,b.status,u,c.u);return J({ok:1})};
}
