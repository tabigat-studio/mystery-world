// Mystery World 3.1 — серверные ежедневные награды и ежедневный вызов (additive, требует миграцию 0009).
// День считает ТОЛЬКО сервер (UTC). Награда выдаётся один раз за (user,kind,day) — UNIQUE в economy_ledger. Клиент баллы не присылает: он шлёт ответы, оценивает сервер.
// GET  /api/rewards/state            -> {day,streak,claimedToday,next:{coins,xp,day}}
// POST /api/rewards/claim            -> {ok,already?,streak,coins,xp,card}
// GET  /api/daily-challenge          -> {day,questions:[{id,opts}],done,result?,top}
// GET  /api/weekly-league            -> {week,top:[{name,pts,days}],me:{rank,pts,days}|null}  (очки = сумма баллов задания дня за неделю UTC, пн–вс)
// POST /api/daily-challenge/submit {answers:[idx...]} -> {ok,score,total,coins,xp}
import GEO from './geo.js';
export const CAL=[[20,10],[25,10],[30,15],[35,15],[40,20],[45,20],[80,50]];
const N=5;
// дивизионы недельной лиги по сумме очков за неделю (максимум 35): 0 Bronze,1 Silver,2 Gold,3 Platinum,4 Diamond,5 Legend
export const DIVS=[0,8,15,22,28,33];
export const divOf=p=>{let d=0;DIVS.forEach((m,i)=>{if(p>=m)d=i});return d};
export const utcDay=(t)=>new Date(t).toISOString().slice(0,10);
const prevDay=d=>utcDay(Date.parse(d+'T00:00:00Z')-86400000);
function h32(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
// одинаковый для всех набор стран дня (детерминированно из даты); правильные ответы наружу не отдаются
export function challengeOf(day){const r=rng(h32('mw-daily:'+day)),n=GEO.ids.length,seen=new Set(),out=[];
 while(out.length<N){const i=Math.floor(r()*n);if(seen.has(i))continue;seen.add(i);out.push(i)}return out}
export function rewardsRoutes(R,D){const{J,E,rl,now}=D;
 async function readBody(r){try{const t=await r.text();if(t.length>4000)return null;return JSON.parse(t||'{}')}catch{return null}}
 const calOf=s=>CAL[(Math.max(1,s)-1)%7];
 R['GET /api/rewards/state']=async(c)=>{if(!await rl(c.env,'rws:'+c.u.id,120,600))return E('rate',429);
  const day=utcDay(now()),row=await c.env.DB.prepare('SELECT last_day,streak,total FROM daily_rewards WHERE user_id=?').bind(c.u.id).first();
  const claimed=!!row&&row.last_day===day,alive=!!row&&(row.last_day===day||row.last_day===prevDay(day));
  const streak=alive?row.streak:0,ns=alive?row.streak+1:1,cal=calOf(ns);
  return J({day,streak,total:row?row.total:0,claimedToday:claimed,next:{day:((ns-1)%7)+1,coins:cal[0],xp:cal[1]}})};
 R['POST /api/rewards/claim']=async(c)=>{if(!await rl(c.env,'rwc:'+c.u.id,30,600))return E('rate',429);
  const t=now(),day=utcDay(t),db=c.env.DB;
  const row=await db.prepare('SELECT last_day,streak,total FROM daily_rewards WHERE user_id=?').bind(c.u.id).first();
  const led=async()=>await db.prepare('SELECT coins,xp FROM economy_ledger WHERE user_id=? AND kind=? AND period=?').bind(c.u.id,'daily',day).first()||{coins:0,xp:0};
  if(row&&row.last_day===day){const l=await led();return J({ok:1,already:1,streak:row.streak,day,coins:l.coins,xp:l.xp})}
  const streak=row&&row.last_day===prevDay(day)?row.streak+1:1,cal=calOf(streak);
  // сначала запись в журнал (UNIQUE защищает от гонок/повторов), потом состояние серии
  const ins=await db.prepare('INSERT INTO economy_ledger(user_id,kind,period,coins,xp,meta,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,kind,period) DO NOTHING').bind(c.u.id,'daily',day,cal[0],cal[1],JSON.stringify({streak}),t).run();
  if(!ins.meta.changes){const l=await led();return J({ok:1,already:1,streak:row?row.streak:streak,day,coins:l.coins,xp:l.xp})}
  await db.prepare('INSERT INTO daily_rewards(user_id,last_day,streak,total,updated) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET last_day=excluded.last_day,streak=excluded.streak,total=daily_rewards.total+1,updated=excluded.updated').bind(c.u.id,day,streak,1,t).run();
  return J({ok:1,streak,day,coins:cal[0],xp:cal[1],card:streak%7===0})};
 R['GET /api/daily-challenge']=async(c)=>{if(!await rl(c.env,'dcg:'+c.u.id,120,600))return E('rate',429);
  const day=utcDay(now()),idx=challengeOf(day),db=c.env.DB;
  const mine=await db.prepare('SELECT score,total FROM daily_results WHERE user_id=? AND day=?').bind(c.u.id,day).first();
  const top=(await db.prepare('SELECT u.display AS name,r.score AS score FROM daily_results r JOIN users u ON u.id=r.user_id WHERE r.day=? ORDER BY r.score DESC,r.created_at ASC LIMIT 10').bind(day).all()).results||[];
  return J({day,kind:'continent',conts:GEO.cont,questions:idx.map(i=>({id:GEO.ids[i]})),done:!!mine,result:mine||null,top})};
 R['GET /api/weekly-league']=async(c)=>{if(!await rl(c.env,'wl:'+c.u.id,60,600))return E('rate',429);
  const t=now(),d=new Date(t),dow=(d.getUTCDay()+6)%7,start=utcDay(t-dow*86400000),end=utcDay(Date.parse(start+'T00:00:00Z')+6*86400000),db=c.env.DB;
  const top=(await db.prepare('SELECT u.display AS name,SUM(r.score) AS pts,COUNT(*) AS days FROM daily_results r JOIN users u ON u.id=r.user_id WHERE r.day>=? AND r.day<=? GROUP BY r.user_id ORDER BY pts DESC,MIN(r.created_at) ASC LIMIT 100').bind(start,end).all()).results||[];
  const my=await db.prepare('SELECT SUM(score) AS pts,COUNT(*) AS days FROM daily_results WHERE user_id=? AND day>=? AND day<=?').bind(c.u.id,start,end).first();
  let me=null;if(my&&my.days){const b=await db.prepare('SELECT COUNT(*) AS n FROM (SELECT user_id FROM daily_results WHERE day>=? AND day<=? GROUP BY user_id HAVING SUM(score)>?)').bind(start,end,my.pts).first();me={rank:b.n+1,pts:my.pts,days:my.days}}
  const ps=utcDay(Date.parse(start+'T00:00:00Z')-7*86400000),pe=utcDay(Date.parse(start+'T00:00:00Z')-86400000);
  const prev=(await db.prepare('SELECT u.display AS name,SUM(r.score) AS pts FROM daily_results r JOIN users u ON u.id=r.user_id WHERE r.day>=? AND r.day<=? GROUP BY r.user_id ORDER BY pts DESC,MIN(r.created_at) ASC LIMIT 3').bind(ps,pe).all()).results||[];
  const dv=o=>({...o,div:divOf(o.pts)});
  return J({week:{start,end},top:top.map(dv),me:me&&dv(me),prev:{start:ps,end:pe,top:prev.map(dv)},divs:DIVS.length})};
 R['POST /api/daily-challenge/submit']=async(c)=>{if(!await rl(c.env,'dcs:'+c.u.id,20,600))return E('rate',429);
  const b=await readBody(c.r);if(!b||!Array.isArray(b.answers)||b.answers.length!==N)return E('bad');
  const a=b.answers.map(x=>Math.floor(+x));if(a.some(x=>!(x>=0&&x<GEO.cont.length)))return E('bad');
  const t=now(),day=utcDay(t),db=c.env.DB,idx=challengeOf(day);
  const score=idx.reduce((s,i,k)=>s+(GEO.c[i]===a[k]?1:0),0);
  const ins=await db.prepare('INSERT INTO daily_results(user_id,day,score,total,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,day) DO NOTHING').bind(c.u.id,day,score,N,t).run();
  if(!ins.meta.changes){const m=await db.prepare('SELECT score,total FROM daily_results WHERE user_id=? AND day=?').bind(c.u.id,day).first();return J({ok:1,already:1,score:m.score,total:m.total})}
  const coins=score*5,xp=score*6+(score===N?10:0);
  await db.prepare('INSERT INTO economy_ledger(user_id,kind,period,coins,xp,meta,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,kind,period) DO NOTHING').bind(c.u.id,'challenge',day,coins,xp,JSON.stringify({score}),t).run();
  return J({ok:1,score,total:N,coins,xp,answers:idx.map((i,k)=>GEO.c[i])})};
}
