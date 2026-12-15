import {MODES} from './questions.js';
import {pushRoutes,pushRun} from './push.js';
export {Room} from './room.js';
const H={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-max-age':'86400'};
const J=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...H,'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
const E=(e,s=400)=>J({error:e},s);
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''),unhex=h=>new Uint8Array(h.match(/../g).map(x=>parseInt(x,16)));
const rndHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function pbk(pw,salt){const k=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},k,256))}
const AV=['globe','compass','map','rocket','mountain','palm','fox','owl','panda','tiger','whale','eagle','cactus','sun','moon','star','explorer','captain','pilot','astro','scientist','hiker','student','chef','cat','dog','rabbit','bear','penguin','koala','turtle','dolphin','backpack','camera','balloon','lantern','bike','kite','g_wave','g_tri','g_circ','g_sq','g_hex','g_dia'];
const CODE='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',mkCode=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>CODE[x%CODE.length]).join('');
const now=()=>Date.now(),ONLINE=90e3,DAY=864e5;
const clean=(s,n)=>String(s??'').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim().slice(0,n);
async function body(r){try{const t=await r.text();if(t.length>4000)return null;return JSON.parse(t||'{}')}catch{return null}}
async function rl(env,key,limit,win){const t=now(),r=await env.DB.prepare('SELECT n,reset FROM rate WHERE k=?').bind(key).first();
 if(Math.random()<.02)await env.DB.prepare('DELETE FROM rate WHERE reset<?').bind(t).run();
 if(!r||r.reset<t){await env.DB.prepare('INSERT OR REPLACE INTO rate(k,n,reset) VALUES(?,1,?)').bind(key,t+win*1000).run();return true}
 if(r.n>=limit)return false;await env.DB.prepare('UPDATE rate SET n=n+1 WHERE k=?').bind(key).run();return true}
const ip=r=>r.headers.get('cf-connecting-ip')||'local';
async function auth(r,env,url){const h=r.headers.get('authorization')||'',t=h.startsWith('Bearer ')?h.slice(7):url.searchParams.get('t');if(!t||t.length!==64)return null;
 const u=await env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').bind(await sha(t),now()).first();
 if(u&&now()-u.last_seen>30e3){await env.DB.prepare('UPDATE users SET last_seen=? WHERE id=?').bind(now(),u.id).run();u.last_seen=now()}return u?{...u,token:t}:null}
const pub=(u,extra={})=>({id:u.pid,name:u.display,avatar:u.avatar,online:now()-u.last_seen<ONLINE,...extra});
const me=u=>({id:u.pid,username:u.username,name:u.display,avatar:u.avatar,privacy:u.privacy,share:u.share||'mao'});
const blocked=async(env,a,b)=>!!(await env.DB.prepare('SELECT 1 x FROM blocks WHERE (blocker=? AND blocked=?) OR (blocker=? AND blocked=?)').bind(a,b,b,a).first());
const areFriends=async(env,a,b)=>!!(await env.DB.prepare('SELECT 1 x FROM friendships WHERE a=? AND b=?').bind(Math.min(a,b),Math.max(a,b)).first());
const byPid=(env,pid)=>env.DB.prepare('SELECT * FROM users WHERE pid=?').bind(String(pid||'').toUpperCase()).first();
async function session(env,uid){const t=rndHex(32);await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(await sha(t),uid,now()+30*DAY).run();
 if(Math.random()<.05)await env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now()).run();return t}
async function stats(env,uid){const s=await env.DB.prepare("SELECT games,wins,points FROM leaderboard_entries WHERE user_id=? AND mode='all'").bind(uid).first();const a=await env.DB.prepare('SELECT key FROM achievements WHERE user_id=? ORDER BY created').bind(uid).all();return{games:s?.games||0,wins:s?.wins||0,points:s?.points||0,achievements:a.results.map(x=>x.key)}}
/* ---------- маршруты ---------- */
const R={};
R['POST /api/register']=async(c)=>{const{r,env}=c;if(!await rl(env,'reg:'+ip(r),8,3600))return E('rate',429);
 const b=await body(r);if(!b)return E('bad');const un=String(b.username||'').toLowerCase(),pw=String(b.password||'');
 if(!/^[a-z0-9_]{3,20}$/.test(un))return E('username');if(pw.length<8||pw.length>100)return E('password');
 const disp=clean(b.name||un,20)||un,av=AV.includes(b.avatar)?b.avatar:'globe';
 if(await env.DB.prepare('SELECT 1 x FROM users WHERE username=?').bind(un).first())return E('taken',409);
 const salt=rndHex(16),hash=await pbk(pw,salt);
 for(let i=0;i<8;i++){const pid='MW-'+String(100000+Math.floor(Math.random()*900000));
  try{const res=await env.DB.prepare('INSERT INTO users(pid,username,display,avatar,pass_hash,salt,last_seen,created) VALUES(?,?,?,?,?,?,?,?)').bind(pid,un,disp,av,hash,salt,now(),now()).run();
   const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(res.meta.last_row_id).first();return J({token:await session(env,u.id),user:me(u)})}
  catch(e){if(!/UNIQUE/i.test(String(e.message)))return E('server',500);if(/username/i.test(String(e.message)))return E('taken',409)}}
 return E('server',500)};
R['POST /api/login']=async(c)=>{const{r,env}=c;if(!await rl(env,'login:'+ip(r),20,600))return E('rate',429);
 const b=await body(r);if(!b)return E('bad');const un=String(b.username||'').toLowerCase();
 if(!await rl(env,'loginu:'+un,8,600))return E('rate',429);
 const u=await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(un).first();
 const h=u?await pbk(String(b.password||''),u.salt):'';if(!u||h!==u.pass_hash)return E('credentials',401);
 return J({token:await session(env,u.id),user:me(u)})};
R['POST /api/logout']=async(c)=>{await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(c.u.token)).run();return J({ok:1})};
R['GET /api/me']=async(c)=>J({user:me(c.u),stats:await stats(c.env,c.u.id),badges:await badgesOf(c.env,c.u.id),geo:await geoOf(c.env,c.u.id)});
R['POST /api/ping']=async(c)=>J({ok:1,now:now()});
R['PATCH /api/me']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const u=c.u,sets=[],v=[];
 if(b.name!==undefined){const n=clean(b.name,20);if(!n)return E('name');sets.push('display=?');v.push(n)}
 if(b.avatar!==undefined){if(!AV.includes(b.avatar))return E('avatar');sets.push('avatar=?');v.push(b.avatar)}
 if(b.privacy!==undefined){if(!['all','friends','none'].includes(b.privacy))return E('privacy');sets.push('privacy=?');v.push(b.privacy)}
 if(b.share!==undefined){const sh=String(b.share);if(!/^[gmao]{0,4}$/.test(sh)||new Set(sh).size!==sh.length)return E('share');sets.push('share=?');v.push(sh)}
 if(sets.length)await c.env.DB.prepare(`UPDATE users SET ${sets.join(',')} WHERE id=?`).bind(...v,u.id).run();
 return J({user:me(await c.env.DB.prepare('SELECT * FROM users WHERE id=?').bind(u.id).first())})};
R['POST /api/account/delete']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'del:'+c.u.id,5,600))return E('rate',429);
 if(await pbk(String(b.password||''),c.u.salt)!==c.u.pass_hash)return E('credentials',401);
 await c.env.DB.prepare('DELETE FROM users WHERE id=?').bind(c.u.id).run();return J({ok:1})};
R['POST /api/password']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'pw:'+c.u.id,5,600))return E('rate',429);
 if(await pbk(String(b.old||''),c.u.salt)!==c.u.pass_hash)return E('credentials',401);const pw=String(b.new||'');if(pw.length<8||pw.length>100)return E('password');
 const salt=rndHex(16);await c.env.DB.prepare('UPDATE users SET salt=?,pass_hash=? WHERE id=?').bind(salt,await pbk(pw,salt),c.u.id).run();
 await c.env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(c.u.id,await sha(c.u.token)).run();return J({ok:1})};
R['GET /api/users/search']=async(c)=>{const q=clean(c.url.searchParams.get('q'),24).toLowerCase();if(q.length<3)return J({users:[]});if(!await rl(c.env,'srch:'+c.u.id,30,60))return E('rate',429);
 let rows;if(/^mw-\d{6}$/.test(q))rows=(await c.env.DB.prepare("SELECT * FROM users WHERE pid=? AND privacy<>'none'").bind(q.toUpperCase()).all()).results;
 else rows=(await c.env.DB.prepare("SELECT * FROM users WHERE privacy='all' AND (username LIKE ? ESCAPE '\\' OR lower(display) LIKE ? ESCAPE '\\') LIMIT 10").bind(q.replace(/[%_\\]/g,'\\$&')+'%',q.replace(/[%_\\]/g,'\\$&')+'%').all()).results;
 const out=[];for(const u of rows){if(u.id===c.u.id||await blocked(c.env,u.id,c.u.id))continue;out.push(pub(u))}return J({users:out})};
const VER='3.0',EVENTS=[{id:'anniv30',badge:'anniv30',start:Date.UTC(2026,11,11),end:Date.UTC(2027,0,31,23,59,59),need:3}];
const shr=u=>String(u.share==null?'mao':u.share);
async function badgesOf(env,uid){return(await env.DB.prepare('SELECT badge,earned,version FROM badges WHERE user_id=? ORDER BY earned').bind(uid).all()).results}
async function geoOf(env,uid){const r=await env.DB.prepare('SELECT data,updated FROM profile_stats WHERE user_id=?').bind(uid).first();if(!r)return null;try{return{...JSON.parse(r.data),updated:r.updated}}catch{return null}}
async function evProgress(env,uid,ev){const r=await env.DB.prepare('SELECT COUNT(*) n FROM match_players mp JOIN matches m ON m.id=mp.match_id WHERE mp.user_id=? AND m.finished>=? AND m.finished<=?').bind(uid,ev.start,ev.end).first();return r?r.n:0}
R['GET /api/users/:id']=async(c)=>{const u=await byPid(c.env,c.p.id);if(!u||await blocked(c.env,u.id,c.u.id))return E('not_found',404);
 const self=u.id===c.u.id,fr=self||await areFriends(c.env,u.id,c.u.id);if(u.privacy==='none'&&!fr)return J({user:pub(u),private:true});
 const sh=shr(u),vis={m:self||sh.includes('m'),a:self||sh.includes('a'),g:self||sh.includes('g'),o:self||sh.includes('o')};
 const user=pub(u,vis.o?{}:{online:false});
 return J({user,friend:fr,self,visible:vis,stats:vis.m?await stats(c.env,u.id):null,badges:vis.a?await badgesOf(c.env,u.id):null,geo:vis.g?await geoOf(c.env,u.id):null})};
R['PUT /api/me/stats']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'gs:'+c.u.id,30,3600))return E('rate',429);
 const n=(v,m)=>Math.max(0,Math.min(m,Math.floor(+v)||0)),best={};
 if(b.best&&typeof b.best==='object')for(const[k,v]of Object.entries(b.best).slice(0,30))if(/^[A-Za-z0-9_]{1,24}$/.test(k))best[k]=n(v,100000);
 const d={countries:n(b.countries,250),score:n(b.score,100000000),streak:n(b.streak,100000),games:n(b.games,10000000),correct:n(b.correct,100000000),best};
 await c.env.DB.prepare('INSERT INTO profile_stats(user_id,data,updated) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,updated=excluded.updated').bind(c.u.id,JSON.stringify(d),now()).run();return J({ok:1})};
const evState=(ev,t)=>t<ev.start?'upcoming':t>ev.end?'ended':'active';
R['GET /api/events']=async(c)=>{const t=now(),out=[];for(const ev of EVENTS){const b=await c.env.DB.prepare('SELECT earned,version FROM badges WHERE user_id=? AND badge=?').bind(c.u.id,ev.badge).first();
 out.push({id:ev.id,badge:ev.badge,start:ev.start,end:ev.end,need:ev.need,state:evState(ev,t),progress:Math.min(ev.need,await evProgress(c.env,c.u.id,ev)),claimed:!!b,earned:b?b.earned:null,version:b?b.version:null})}
 return J({now:t,events:out})};
R['POST /api/events/claim']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const ev=EVENTS.find(e=>e.id===b.id);if(!ev)return E('no_event',404);
 if(!await rl(c.env,'claim:'+c.u.id,20,600))return E('rate',429);
 const ex=await c.env.DB.prepare('SELECT earned FROM badges WHERE user_id=? AND badge=?').bind(c.u.id,ev.badge).first();if(ex)return J({error:'already_claimed',earned:ex.earned},409);
 const t=now();if(evState(ev,t)!=='active')return E('event_inactive',403);
 if(await evProgress(c.env,c.u.id,ev)<ev.need)return E('requirement',403);
 const r=await c.env.DB.prepare('INSERT OR IGNORE INTO badges(user_id,badge,earned,version) VALUES(?,?,?,?)').bind(c.u.id,ev.badge,t,VER).run();
 if(!r.meta.changes)return E('already_claimed',409);return J({ok:1,badge:ev.badge,earned:t,version:VER})};
R['GET /api/friends']=async(c)=>{const rows=(await c.env.DB.prepare('SELECT u.* FROM friendships f JOIN users u ON u.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=? ORDER BY u.display').bind(c.u.id,c.u.id,c.u.id).all()).results;const ids=rows.map(u=>u.id),ph=ids.map(()=>'?').join(',');let inroom=new Map();
 if(ids.length){for(const r of(await c.env.DB.prepare(`SELECT p.user_id uid,r.status FROM room_players p JOIN rooms r ON r.code=p.code WHERE p.user_id IN(${ph}) AND r.status IN('open','playing') AND r.expires>?`).bind(...ids,now()).all()).results)inroom.set(r.uid,r.status==='playing'?'playing':(inroom.get(r.uid)||'lobby'))}
 return J({friends:rows.map(u=>{const o=shr(u).includes('o'),on=o&&now()-u.last_seen<ONLINE;return pub(u,{online:on,state:o?(inroom.get(u.id)||(on?'online':'offline')):'hidden'})})})};
R['GET /api/friends/requests']=async(c)=>{const inc=(await c.env.DB.prepare('SELECT r.id rid,r.created,u.* FROM friend_requests r JOIN users u ON u.id=r.from_id WHERE r.to_id=? ORDER BY r.created DESC').bind(c.u.id).all()).results,out=(await c.env.DB.prepare('SELECT r.id rid,r.created,u.* FROM friend_requests r JOIN users u ON u.id=r.to_id WHERE r.from_id=? ORDER BY r.created DESC').bind(c.u.id).all()).results;
 const f=a=>a.map(u=>({rid:u.rid,created:u.created,user:pub(u)}));return J({incoming:f(inc),outgoing:f(out)})};
async function makeFriends(env,a,b){const x=Math.min(a,b),y=Math.max(a,b);await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO friendships(a,b,created) VALUES(?,?,?)').bind(x,y,now()),env.DB.prepare('DELETE FROM friend_requests WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)').bind(a,b,b,a),env.DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,'first_friend',?),(?,'first_friend',?)").bind(a,now(),b,now())])}
R['POST /api/friends/request']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'frq:'+c.u.id,20,3600))return E('rate',429);
 const t=await byPid(c.env,b.id);if(!t||t.id===c.u.id||await blocked(c.env,t.id,c.u.id))return E('not_found',404);
 if(await areFriends(c.env,t.id,c.u.id))return E('already_friends',409);if(t.privacy==='none')return E('not_allowed',403);
 const rev=await c.env.DB.prepare('SELECT id FROM friend_requests WHERE from_id=? AND to_id=?').bind(t.id,c.u.id).first();if(rev){await makeFriends(c.env,c.u.id,t.id);return J({ok:1,friends:true})}
 if(await c.env.DB.prepare('SELECT 1 x FROM friend_requests WHERE from_id=? AND to_id=?').bind(c.u.id,t.id).first())return E('duplicate',409);
 const n=await c.env.DB.prepare('SELECT COUNT(*) n FROM friend_requests WHERE from_id=?').bind(c.u.id).first();if(n.n>=50)return E('too_many',429);
 await c.env.DB.prepare('INSERT INTO friend_requests(from_id,to_id,created) VALUES(?,?,?)').bind(c.u.id,t.id,now()).run();return J({ok:1})};
R['POST /api/friends/respond']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');const q=await c.env.DB.prepare('SELECT * FROM friend_requests WHERE id=? AND to_id=?').bind(+b.rid||0,c.u.id).first();if(!q)return E('not_found',404);
 if(b.accept){if(await blocked(c.env,q.from_id,c.u.id)){await c.env.DB.prepare('DELETE FROM friend_requests WHERE id=?').bind(q.id).run();return E('not_found',404)}await makeFriends(c.env,c.u.id,q.from_id)}
 else await c.env.DB.prepare('DELETE FROM friend_requests WHERE id=?').bind(q.id).run();return J({ok:1})};
R['POST /api/friends/cancel']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');await c.env.DB.prepare('DELETE FROM friend_requests WHERE id=? AND from_id=?').bind(+b.rid||0,c.u.id).run();return J({ok:1})};
R['POST /api/friends/remove']=async(c)=>{const b=await body(c.r);const t=b&&await byPid(c.env,b.id);if(!t)return E('not_found',404);await c.env.DB.prepare('DELETE FROM friendships WHERE a=? AND b=?').bind(Math.min(t.id,c.u.id),Math.max(t.id,c.u.id)).run();return J({ok:1})};
R['POST /api/block']=async(c)=>{const b=await body(c.r);const t=b&&await byPid(c.env,b.id);if(!t||t.id===c.u.id)return E('not_found',404);
 await c.env.DB.batch([c.env.DB.prepare('INSERT OR IGNORE INTO blocks(blocker,blocked,created) VALUES(?,?,?)').bind(c.u.id,t.id,now()),c.env.DB.prepare('DELETE FROM friendships WHERE a=? AND b=?').bind(Math.min(t.id,c.u.id),Math.max(t.id,c.u.id)),c.env.DB.prepare('DELETE FROM friend_requests WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)').bind(c.u.id,t.id,t.id,c.u.id),c.env.DB.prepare("UPDATE invitations SET status='declined' WHERE status='pending' AND ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?))").bind(c.u.id,t.id,t.id,c.u.id)]);return J({ok:1})};
R['POST /api/unblock']=async(c)=>{const b=await body(c.r);const t=b&&await byPid(c.env,b.id);if(!t)return E('not_found',404);await c.env.DB.prepare('DELETE FROM blocks WHERE blocker=? AND blocked=?').bind(c.u.id,t.id).run();return J({ok:1})};
R['GET /api/blocks']=async(c)=>J({users:(await c.env.DB.prepare('SELECT u.* FROM blocks b JOIN users u ON u.id=b.blocked WHERE b.blocker=?').bind(c.u.id).all()).results.map(u=>pub(u))});
R['POST /api/report']=async(c)=>{const b=await body(c.r);const t=b&&await byPid(c.env,b.id);if(!t||t.id===c.u.id)return E('not_found',404);if(!await rl(c.env,'rep:'+c.u.id,10,3600))return E('rate',429);
 const why=clean(b.reason,200);if(!why)return E('reason');await c.env.DB.prepare('INSERT INTO reports(reporter,target,reason,created) VALUES(?,?,?,?)').bind(c.u.id,t.id,why,now()).run();return J({ok:1})};
/* ---------- комнаты и приглашения ---------- */
const SZ=[2,4,6,8,10,15,20,30];
async function newRoom(env,u,o,kind,pub){const mode=MODES.includes(o.mode)?o.mode:'mixed',rounds=Math.min(20,Math.max(3,+o.rounds||8)),secs=Math.min(60,Math.max(5,+o.secs||15)),max=kind==='duel'?2:(SZ.includes(+o.max)?+o.max:4);
 const open=await env.DB.prepare("SELECT COUNT(*) n FROM rooms WHERE owner=? AND status IN('open','playing') AND expires>?").bind(u.id,now()).first();if(open.n>=5)return null;
 for(let i=0;i<8;i++){const code=mkCode(6);try{await env.DB.batch([env.DB.prepare('INSERT INTO rooms(code,owner,mode,rounds,secs,max_players,kind,created,expires,pub) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(code,u.id,mode,rounds,secs,max,kind,now(),now()+(pub?20*60e3:6*3600e3),pub?1:0),env.DB.prepare('INSERT INTO room_players(code,user_id,joined) VALUES(?,?,?)').bind(code,u.id,now())]);return{code,mode,rounds,secs,max,kind,pub:pub?1:0}}catch{}}return null}
const invLink=code=>'?inv='+code;
async function newInvite(env,from,to,room){for(let i=0;i<8;i++){const code=mkCode(8);try{await env.DB.prepare('INSERT INTO invitations(code,from_id,to_id,room,created,expires) VALUES(?,?,?,?,?,?)').bind(code,from,to,room,now(),now()+(room?3600e3:7*DAY)).run();return code}catch{}}return null}
async function joinRoom(env,u,code){const r=await env.DB.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();if(!r||r.expires<now())return{e:'room_not_found'};
 const mem=await env.DB.prepare('SELECT 1 x FROM room_players WHERE code=? AND user_id=?').bind(code,u.id).first();if(mem)return{room:r};
 if(r.status!=='open')return{e:'room_closed'};if(await blocked(env,r.owner,u.id))return{e:'room_not_found'};
 const n=await env.DB.prepare('SELECT COUNT(*) n FROM room_players WHERE code=?').bind(code).first();if(n.n>=r.max_players)return{e:'room_full'};
 await env.DB.prepare('INSERT OR IGNORE INTO room_players(code,user_id,joined) VALUES(?,?,?)').bind(code,u.id,now()).run();return{room:r}}
const roomOut=r=>({code:r.code,mode:r.mode,rounds:r.rounds,secs:r.secs,max:r.max_players,kind:r.kind,status:r.status,pub:r.pub?1:0});
R['POST /api/rooms']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'room:'+c.u.id,20,3600))return E('rate',429);const r=await newRoom(c.env,c.u,b,'room');return r?J({room:r}):E('too_many',429)};
R['POST /api/quick']=async(c)=>{if(!await rl(c.env,'quick:'+c.u.id,30,600))return E('rate',429);const t=now();
 const mine=await c.env.DB.prepare("SELECT r.* FROM rooms r JOIN room_players p ON p.code=r.code WHERE p.user_id=? AND r.pub=1 AND r.status='open' AND r.expires>? LIMIT 1").bind(c.u.id,t).first();
 if(mine)return J({room:roomOut(mine),again:1});
 const cand=await c.env.DB.prepare("SELECT r.* FROM rooms r WHERE r.pub=1 AND r.status='open' AND r.expires>? AND (SELECT COUNT(*) FROM room_players p WHERE p.code=r.code)<r.max_players AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=r.owner AND b.blocked=?) OR (b.blocker=? AND b.blocked=r.owner)) ORDER BY (SELECT COUNT(*) FROM room_players p WHERE p.code=r.code) DESC,r.created LIMIT 5").bind(t,c.u.id,c.u.id).all();
 for(const r of cand.results||[]){const o=await joinRoom(c.env,c.u,r.code);if(o.room)return J({room:roomOut(o.room),created:0})}
 const r=await newRoom(c.env,c.u,{mode:'mixed',rounds:8,secs:15,max:8},'room',true);return r?J({room:r,created:1}):E('too_many',429)};
R['POST /api/rooms/leave']=async(c)=>{const b=await body(c.r);const code=String(b&&b.code||'').toUpperCase().slice(0,8);await c.env.DB.prepare('DELETE FROM room_players WHERE code=? AND user_id=?').bind(code,c.u.id).run();
 const n=await c.env.DB.prepare('SELECT COUNT(*) n FROM room_players WHERE code=?').bind(code).first();if(!n.n)await c.env.DB.prepare("UPDATE rooms SET status='closed' WHERE code=? AND status='open'").bind(code).run();return J({ok:1})};
R['POST /api/rooms/join']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'join:'+c.u.id,30,600))return E('rate',429);const o=await joinRoom(c.env,c.u,String(b.code||'').toUpperCase().slice(0,8));return o.e?E(o.e,404):J({room:roomOut(o.room)})};
R['POST /api/invites']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'inv:'+c.u.id,30,3600))return E('rate',429);
 let to=null;if(b.to){const t=await byPid(c.env,b.to);if(!t||t.id===c.u.id||await blocked(c.env,t.id,c.u.id))return E('not_found',404);
  const fr=await areFriends(c.env,t.id,c.u.id);if(!fr&&t.privacy!=='all')return E('not_allowed',403);
  const dup=await c.env.DB.prepare("SELECT COUNT(*) n FROM invitations WHERE from_id=? AND to_id=? AND status='pending' AND expires>?").bind(c.u.id,t.id,now()).first();if(dup.n>=3)return E('duplicate',409);to=t.id}
 let room=null;if(b.room){const code=String(b.room).toUpperCase();const m=await c.env.DB.prepare('SELECT 1 x FROM room_players WHERE code=? AND user_id=?').bind(code,c.u.id).first();if(!m)return E('room_not_found',404);room=code}
 const code=await newInvite(c.env,c.u.id,to,room);return code?J({code,link:invLink(code),room}):E('server',500)};
R['GET /api/invites']=async(c)=>{const rows=(await c.env.DB.prepare("SELECT i.code,i.room,i.expires,u.*,r.mode,r.kind,r.rounds FROM invitations i JOIN users u ON u.id=i.from_id LEFT JOIN rooms r ON r.code=i.room WHERE i.to_id=? AND i.status='pending' AND i.expires>? ORDER BY i.created DESC LIMIT 30").bind(c.u.id,now()).all()).results;
 return J({invites:rows.map(x=>({code:x.code,room:x.room,mode:x.mode,kind:x.kind,expires:x.expires,from:pub(x)}))})};
R['POST /api/invites/respond']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'invr:'+c.u.id,40,600))return E('rate',429);
 const i=await c.env.DB.prepare('SELECT * FROM invitations WHERE code=?').bind(String(b.code||'').toUpperCase().slice(0,8)).first();
 if(!i||i.status!=='pending')return E('invite_invalid',404);if(i.expires<now()){await c.env.DB.prepare("UPDATE invitations SET status='expired' WHERE code=?").bind(i.code).run();return E('invite_expired',410)}
 if(i.to_id&&i.to_id!==c.u.id)return E('invite_invalid',404);if(i.from_id===c.u.id)return E('invite_invalid',404);if(await blocked(c.env,i.from_id,c.u.id))return E('invite_invalid',404);
 if(!b.accept){await c.env.DB.prepare("UPDATE invitations SET status='declined' WHERE code=?").bind(i.code).run();return J({ok:1})}
 if(i.room){const o=await joinRoom(c.env,c.u,i.room);if(o.e)return E(o.e,404);await c.env.DB.prepare("UPDATE invitations SET status='accepted' WHERE code=?").bind(i.code).run();return J({room:roomOut(o.room)})}
 await makeFriends(c.env,c.u.id,i.from_id);await c.env.DB.prepare("UPDATE invitations SET status='accepted' WHERE code=?").bind(i.code).run();return J({friends:true})};
R['POST /api/duel']=async(c)=>{const b=await body(c.r);if(!b)return E('bad');if(!await rl(c.env,'duel:'+c.u.id,20,3600))return E('rate',429);
 const t=await byPid(c.env,b.to);if(!t||await blocked(c.env,t.id,c.u.id)||t.id===c.u.id)return E('not_found',404);if(!await areFriends(c.env,t.id,c.u.id))return E('not_friends',403);
 const r=await newRoom(c.env,c.u,b,'duel');if(!r)return E('too_many',429);const code=await newInvite(c.env,c.u.id,t.id,r.code);return J({room:r,invite:code})};
R['GET /api/matches']=async(c)=>{const rows=(await c.env.DB.prepare('SELECT m.id,m.mode,m.rounds,m.players,m.finished,mp.score,mp.correct,mp.place,(m.winner=?) won FROM match_players mp JOIN matches m ON m.id=mp.match_id WHERE mp.user_id=? ORDER BY m.finished DESC LIMIT 20').bind(c.u.id,c.u.id).all()).results;
 const out=[];for(const m of rows){const o=(await c.env.DB.prepare('SELECT u.pid,u.display,u.avatar,mp.score,mp.place FROM match_players mp JOIN users u ON u.id=mp.user_id WHERE mp.match_id=? AND mp.user_id<>? LIMIT 7').bind(m.id,c.u.id).all()).results;out.push({...m,won:!!m.won,others:o.map(x=>({id:x.pid,name:x.display,avatar:x.avatar,score:x.score,place:x.place}))})}return J({matches:out})};
R['GET /api/leaderboard']=async(c)=>{const mode=MODES.includes(c.url.searchParams.get('mode'))?c.url.searchParams.get('mode'):'all',sc=c.url.searchParams.get('scope')==='friends';
 const rows=(await c.env.DB.prepare(`SELECT u.pid,u.display,u.avatar,l.games,l.wins,l.points FROM leaderboard_entries l JOIN users u ON u.id=l.user_id WHERE l.mode=? AND u.privacy<>'none'${sc?' AND (u.id=? OR u.id IN (SELECT CASE WHEN a=? THEN b ELSE a END FROM friendships WHERE a=? OR b=?))':''} ORDER BY l.points DESC LIMIT 20`).bind(...(sc?[mode,c.u.id,c.u.id,c.u.id,c.u.id]:[mode])).all()).results;
 return J({mode,top:rows.map((x,i)=>({rank:i+1,id:x.pid,name:x.display,avatar:x.avatar,games:x.games,wins:x.wins,points:x.points}))})};
/* ---------- роутер ---------- */
function match(method,path){const k=method+' '+path;if(R[k])return[R[k],{}];const m=path.match(/^\/api\/users\/([A-Za-z0-9-]{1,12})$/);if(m&&method==='GET'&&path!=='/api/users/search')return[R['GET /api/users/:id'],{id:m[1]}];return null}
const PUBLIC=new Set(['POST /api/register','POST /api/login','GET /api/push/key','POST /api/push/subscribe','POST /api/push/unsubscribe']);
pushRoutes(R,{J,E,body,rl,now});
export default{async scheduled(ev,env,ctx){ctx.waitUntil(pushRun(env).catch(e=>console.error('push',e&&e.stack||e)))},
async fetch(r,env){const url=new URL(r.url);
 if(env.DEV==='1'&&url.pathname==='/__push_run')return J(await pushRun(env,+url.searchParams.get('now')||Date.now()));
 if(r.method==='OPTIONS')return new Response(null,{status:204,headers:H});
 try{
  if(url.pathname==='/'||url.pathname==='/api')return J({name:'mystery-world-api',version:'3.0',ok:true});
  const ws=url.pathname.match(/^\/ws\/([A-Z0-9]{6})$/);
  if(ws){if(r.headers.get('Upgrade')!=='websocket')return E('ws_only',426);const u=await auth(r,env,url);if(!u)return E('auth',401);
   const room=await env.DB.prepare('SELECT * FROM rooms WHERE code=?').bind(ws[1]).first();if(!room||room.expires<now()||room.status==='closed')return E('room_not_found',404);
   const mem=await env.DB.prepare('SELECT 1 x FROM room_players WHERE code=? AND user_id=?').bind(ws[1],u.id).first();if(!mem)return E('forbidden',403);
   const bl=await env.DB.prepare('SELECT u.pid p FROM blocks b JOIN users u ON u.id=CASE WHEN b.blocker=? THEN b.blocked ELSE b.blocker END WHERE b.blocker=? OR b.blocked=?').bind(u.id,u.id,u.id).all();
   const h=new Headers({Upgrade:'websocket','x-blk':JSON.stringify((bl.results||[]).map(x=>x.p)),'x-uid':String(u.id),'x-pid':u.pid,'x-name':encodeURIComponent(u.display),'x-avatar':u.avatar,'x-cfg':JSON.stringify({code:room.code,owner:room.owner,mode:room.mode,rounds:room.rounds,secs:room.secs,max:room.max_players,kind:room.kind,pub:room.pub?1:0})});
   return env.ROOM.get(env.ROOM.idFromName(room.code)).fetch('https://room/ws',{headers:h})}
  const m=match(r.method,url.pathname);if(!m)return E('not_found',404);
  const key=r.method+' '+url.pathname;let u=null;
  if(!PUBLIC.has(key)){u=await auth(r,env,url);if(!u)return E('auth',401)}
  return await m[0]({r,env,url,u,p:m[1]})}
 catch(e){console.error(e&&e.stack||e);return E('server',500)}}};
