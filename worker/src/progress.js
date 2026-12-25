// Mystery World 3.0.1 — синхронизация игрового прогресса (additive). Данные привязаны ТОЛЬКО к user_id из сеанса (IDOR невозможен).
// GET /api/me/progress[?since=REV]  -> {progress:null} | {rev,updated,data} | {rev,unchanged:true}
// PUT /api/me/progress {base,data,device} -> {ok,rev}; 409 {error:'conflict',rev,data} при устаревшем base; 409 empty_progress, если новая версия «пустая», а на сервере есть прогресс.
const MAX=200000;
// допустимые верхние ключи = игровой прогресс (UI-настройки, токены и пр. на сервер не уходят)
export const KEYS=['score','correct','streak','bestStreak','sharp','solved','countries','best','journey','wrong','games','coins','landmarks','stamps','unlocked','runs','recent','visited','capLevel','trip','tripsDone','daily','dailyStreak','dailyBest','dailyLast','stats','exp','adv','regions','customs','camp','medals','secret','secretLevel','world','rexp','rcLevel','marathon','quests','errors','campaign','regionx','regionq','rw','diff','classicDiff'];
const empty=d=>!d||((+d.score||0)===0&&!(d.countries&&d.countries.length)&&(+d.games||0)===0&&(+d.correct||0)===0&&!(d.landmarks&&d.landmarks.length)&&!Object.keys(d.solved||{}).length);
function sane(v,depth){if(depth>8)return false;if(v===null||typeof v==='boolean')return true;if(typeof v==='number')return Number.isFinite(v);if(typeof v==='string')return v.length<=2000;
 if(Array.isArray(v))return v.length<=5000&&v.every(x=>sane(x,depth+1));
 if(typeof v==='object'){const k=Object.keys(v);if(k.length>5000)return false;return k.every(x=>x.length<=100&&x!=='__proto__'&&sane(v[x],depth+1))}return false}
export function progressRoutes(R,D){const{J,E,rl,now}=D;
 async function readBody(r){try{const t=await r.text();if(t.length>MAX+2000)return 'big';return JSON.parse(t||'{}')}catch{return null}}
 R['GET /api/me/progress']=async(c)=>{if(!await rl(c.env,'pg:'+c.u.id,240,600))return E('rate',429);
  const row=await c.env.DB.prepare('SELECT rev,data,updated FROM progress_sync WHERE user_id=?').bind(c.u.id).first();
  if(!row)return J({progress:null});const since=+c.url.searchParams.get('since')||0;if(since&&since===row.rev)return J({rev:row.rev,unchanged:true,updated:row.updated});
  return J({rev:row.rev,updated:row.updated,data:JSON.parse(row.data)})};
 R['PUT /api/me/progress']=async(c)=>{if(!await rl(c.env,'pp:'+c.u.id,120,600))return E('rate',429);
  const b=await readBody(c.r);if(b==='big')return E('too_big',413);if(!b||typeof b!=='object'||!b.data||typeof b.data!=='object'||Array.isArray(b.data))return E('bad');
  const data={};for(const k of Object.keys(b.data)){if(!KEYS.includes(k))continue;data[k]=b.data[k]}   // лишние ключи молча отбрасываются
  if(!sane(data,0))return E('bad');const txt=JSON.stringify(data);if(txt.length>MAX)return E('too_big',413);
  const base=Math.max(0,Math.floor(+b.base)||0),dev=String(b.device||'').replace(/[^\w .:-]/g,'').slice(0,40),t=now();
  const cur=await c.env.DB.prepare('SELECT rev,data FROM progress_sync WHERE user_id=?').bind(c.u.id).first();
  if(!cur){   // первая запись; пустой прогресс на сервер не кладём
   if(empty(data))return E('empty_progress',409);
   const r=await c.env.DB.prepare('INSERT INTO progress_sync(user_id,rev,data,size,updated,device) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(c.u.id,1,txt,txt.length,t,dev).run();
   if(r.meta.changes)return J({ok:1,rev:1});
   const n=await c.env.DB.prepare('SELECT rev,data FROM progress_sync WHERE user_id=?').bind(c.u.id).first();return J({error:'conflict',rev:n.rev,data:JSON.parse(n.data)},409)}
  if(base!==cur.rev)return J({error:'conflict',rev:cur.rev,data:JSON.parse(cur.data)},409);   // клиент объединяет и повторяет
  let old;try{old=JSON.parse(cur.data)}catch{old={}}
  if(empty(data)&&!empty(old))return E('empty_progress',409);   // никогда не затираем существующий прогресс пустым
  const r=await c.env.DB.prepare('UPDATE progress_sync SET rev=rev+1,data=?,size=?,updated=?,device=? WHERE user_id=? AND rev=?').bind(txt,txt.length,t,dev,c.u.id,cur.rev).run();
  if(!r.meta.changes){const n=await c.env.DB.prepare('SELECT rev,data FROM progress_sync WHERE user_id=?').bind(c.u.id).first();return J({error:'conflict',rev:n.rev,data:JSON.parse(n.data)},409)}
  return J({ok:1,rev:cur.rev+1})};
}
