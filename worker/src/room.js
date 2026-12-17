const STKN=67;
import {makeQuestions,checkRoute,optLen,MODES} from './questions.js';
import * as AI from './ai.js';
const PAUSE=4000,LOBBY_TTL=6*3600e3,GRACE=30e3,CD=3000;
export class Room{
 constructor(state,env){this.st=state;this.env=env;this.S=null;this.ws=new Map();this.blk=new Map();this.lastSt=new Map()}
 async load(){if(!this.S)this.S=(await this.st.storage.get('s'))||null;return this.S}
 async save(){await this.st.storage.put('s',this.S)}
 async fetch(req){
  if(new URL(req.url).pathname==='/kick'){const pid=req.headers.get('x-pid'),w=this.ws.get(pid);if(w){try{w.close(4003,'session_ended')}catch{}}return new Response('ok')}   // закрыть сокет пользователя (блокировка / отзыв сеансов / смена пароля)
  if(req.headers.get('Upgrade')!=='websocket')return new Response('ws only',{status:426});
  const h=req.headers,me={uid:+h.get('x-uid'),pid:h.get('x-pid'),name:decodeURIComponent(h.get('x-name')),avatar:h.get('x-avatar')},cfg=JSON.parse(h.get('x-cfg'));
  await this.load();this.blk.set(me.pid,new Set(JSON.parse(h.get('x-blk')||'[]')));
  if(!this.S)this.S={cfg,phase:'lobby',players:{},owner:cfg.owner,qs:[],qi:-1,qPhase:'',qStart:0,qEnd:0,nextAt:0,created:Date.now()};
  if(this.S.phase==='lobby'&&!this.S.players[me.pid]&&this.humans().length>=this.S.cfg.max)return new Response('full',{status:409});
  if(this.S.phase!=='lobby'&&!this.S.players[me.pid])return new Response('started',{status:409});
  const p=this.S.players[me.pid]||(this.S.players[me.pid]={uid:me.uid,pid:me.pid,ready:me.uid===cfg.owner,score:0,correct:0,ans:{}});
  p.name=me.name;p.avatar=me.avatar;delete p.off;if(this.S.cfg.team&&!p.team)this.assignTeam(p);
  const pair=new WebSocketPair(),[c,s]=Object.values(pair);s.accept();
  const old=this.ws.get(me.pid);if(old){try{old.close(4000,'replaced')}catch{}}
  this.ws.set(me.pid,s);
  s.addEventListener('message',e=>this.onMsg(me,s,e.data).catch(()=>{}));
  s.addEventListener('close',()=>{try{s.close()}catch{}if(this.ws.get(me.pid)===s){this.ws.delete(me.pid);this.afterDrop().catch(()=>{})}});
  await this.save();this.snapshot(me.pid,s);this.broadcastLobby();await this.maybeAuto();
  return new Response(null,{status:101,webSocket:c})}
 conn(pid){return this.ws.has(pid)||!!(this.S&&this.S.players[pid]&&this.S.players[pid].ai)}
 humans(){return Object.values(this.S.players).filter(p=>!p.ai)}
 send(ws,o){try{ws.send(JSON.stringify(o))}catch{}}
 all(o){for(const ws of this.ws.values())this.send(ws,o)}
 lobbyInfo(){const S=this.S;return{t:'lobby',phase:S.phase,cfg:{code:S.cfg.code,mode:S.cfg.mode,rounds:S.cfg.rounds,secs:S.cfg.secs,max:S.cfg.max,kind:S.cfg.kind,pub:S.cfg.pub?1:0,team:S.cfg.team||null},votes:this.tally(),owner:Object.values(S.players).find(p=>p.uid===S.owner)?.pid||null,players:Object.values(S.players).map(p=>({pid:p.pid,name:p.name,avatar:p.avatar,ready:p.ready,online:this.conn(p.pid),score:p.score,ai:p.ai?1:0,lv:p.lv||0,team:p.team||null,vote:S.votes&&S.votes[p.pid]||null}))}}
 broadcastLobby(){this.all(this.lobbyInfo())}
 snapshot(pid,ws){const S=this.S;this.send(ws,this.lobbyInfo());
  if(S.phase==='playing'&&S.qi>=0){const q=S.qs[S.qi];this.send(ws,{t:'q',i:S.qi,n:S.qs.length,q:q.pub,start:S.qStart,end:S.qEnd,now:Date.now(),answered:!!S.players[pid].ans[S.qi]});
   if(S.qPhase==='reveal')this.send(ws,this.revealMsg());}
  if(S.phase==='done')this.send(ws,this.S.final)}
 async onMsg(me,ws,raw){
  if(typeof raw!=='string'||raw.length>2000)return;let m;try{m=JSON.parse(raw)}catch{return}
  const S=this.S,p=S.players[me.pid];if(!p)return;
  if(m.t==='ping')return this.send(ws,{t:'pong',now:Date.now()});
  if(S.phase==='lobby'&&['lay','team','vote','reroll'].includes(m.t))return this.lobbyMsg(p,ws,m);
  if(m.t==='sync')return this.snapshot(me.pid,ws);
  if(m.t==='leave'&&S.phase==='lobby'){await this.drop(p);try{ws.close(1000,'left')}catch{}return}
  if(m.t==='st'){const k=m.k|0;if(k<0||k>=STKN||S.phase==='done')return;const t=Date.now();if(t-(this.lastSt.get(p.pid)||0)<1200)return this.send(ws,{t:'err',e:'rate'});this.lastSt.set(p.pid,t);
   const mb=this.blk.get(p.pid)||new Set();for(const[pid,w]of this.ws){if(mb.has(pid)||(this.blk.get(pid)||new Set()).has(p.pid))continue;this.send(w,{t:'st',pid:p.pid,k})}return}
  if(m.t==='ready'&&S.phase==='lobby'){p.ready=!!m.v||p.uid===S.owner;await this.save();this.broadcastLobby();return this.maybeAuto()}
  if(m.t==='start'&&S.phase==='lobby'){if(p.uid!==S.owner)return this.send(ws,{t:'err',e:'not_owner'});return this.start(ws)}
  if((m.t==='answer'||m.t==='route')&&S.phase==='playing'&&S.qPhase==='ask')return this.answer(p,ws,m)}
 async maybeAuto(){const S=this.S;if(S.phase!=='lobby'||S.cfg.kind!=='duel')return;const ps=Object.values(S.players);if(ps.length===2&&ps.every(p=>p.ready&&this.conn(p.pid)))await this.start()}
 async start(ws){const S=this.S,ps=Object.values(S.players).filter(p=>this.conn(p.pid)),hum=ps.filter(p=>!p.ai);
  if(S.cfg.team){const tm=t=>ps.filter(p=>p.team===t).length;if(!hum.length||!tm('A')||!tm('B')){if(ws)this.send(ws,{t:'err',e:'need_teams'});return}if(hum.some(p=>!p.team)){if(ws)this.send(ws,{t:'err',e:'no_team'});return}}
  else if(ps.length<2){if(ws)this.send(ws,{t:'err',e:'need_players'});return}
  if(!hum.every(p=>p.ready)){if(ws)this.send(ws,{t:'err',e:'not_ready'});return}
  for(const k of Object.keys(S.players))if(!this.conn(k))delete S.players[k];
  S.cfg.mode=this.pickMode();
  S.phase='playing';S.started=Date.now();S.qs=makeQuestions(S.cfg.mode,S.cfg.rounds);S.qi=-1;
  await this.env.DB.prepare("UPDATE rooms SET status='playing' WHERE code=?").bind(S.cfg.code).run().catch(()=>{});
  S.qPhase='cd';S.cdEnd=Date.now()+CD;await this.save();await this.st.storage.setAlarm(S.cdEnd);this.all({t:'start',cd:CD,now:Date.now()})}
 qSecs(q){return q.pub.type==='route'?Math.min(180,Math.max(45,this.S.cfg.secs*4)):this.S.cfg.secs}
 async nextQ(){const S=this.S;S.qi++;if(S.qi>=S.qs.length)return this.finish();
  const q=S.qs[S.qi];S.qPhase='ask';S.qStart=Date.now();S.qEnd=S.qStart+this.qSecs(q)*1000;
  S.plan={};const tot=this.qSecs(q)*1000;for(const a of Object.values(S.players))if(a.ai){const L=AI.LV[a.lv],f=a.form||(a.form=AI.mkForm(L)),ms=AI.delay(L,q.pub,tot);if(ms<tot-250)S.plan[a.pid]={at:S.qStart+ms,dec:AI.decide(L,q.pub,f),ms}}
  await this.save();await this.st.storage.setAlarm(this.nextDue());
  this.all({t:'q',i:S.qi,n:S.qs.length,q:q.pub,start:S.qStart,end:S.qEnd,now:Date.now(),answered:false})}
 async answer(p,ws,m){const S=this.S,q=S.qs[S.qi];
  if(m.q!==S.qi)return this.send(ws,{t:'err',e:'stale'});
  if(p.ans[S.qi])return this.send(ws,{t:'err',e:'dup'});
  const now=Date.now();if(now>S.qEnd+500)return this.send(ws,{t:'err',e:'late'});
  const tot=this.qSecs(q)*1000,left=Math.max(0,S.qEnd-now);let ok=false,pts=0;
  if(q.pub.type==='route'){if(m.t!=='route')return;const len=checkRoute(q,m.path);ok=len!=null;if(ok)pts=Math.max(20,100-15*(len-q.opt))+Math.round(30*left/tot);else pts=0}
  else{if(m.t!=='answer'||!q.pub.o.includes(m.a))return this.send(ws,{t:'err',e:'bad'});ok=m.a===q.ans;if(ok)pts=100+Math.round(50*left/tot)}
  p.ans[S.qi]={ok,pts,ms:Math.min(tot,now-S.qStart),a:m.t==='route'?null:m.a};p.score+=pts;if(ok)p.correct++;
  await this.save();this.send(ws,{t:'ack',i:S.qi});this.all({t:'prog',i:S.qi,answered:Object.values(S.players).filter(x=>x.ans[S.qi]).map(x=>x.pid)});
  await this.checkAll()}
 async checkAll(){const S=this.S;if(S.qPhase!=='ask')return;const need=Object.values(S.players).filter(p=>this.conn(p.pid));if(need.every(p=>p.ans[S.qi]))await this.reveal()}
 async drop(p){const S=this.S;delete S.players[p.pid];this.ws.delete(p.pid);
  await this.env.DB.prepare('DELETE FROM room_players WHERE code=? AND user_id=?').bind(S.cfg.code,p.uid).run().catch(()=>{});
  delete S.votes?.[p.pid];const left=this.humans();
  if(!left.length){await this.env.DB.prepare("UPDATE rooms SET status='closed' WHERE code=? AND status='open'").bind(S.cfg.code).run().catch(()=>{});await this.st.storage.deleteAll();this.S=null;return}
  if(S.owner===p.uid){const n=left.find(x=>this.conn(x.pid))||left[0];S.owner=n.uid;n.ready=true;await this.env.DB.prepare('UPDATE rooms SET owner=? WHERE code=?').bind(n.uid,S.cfg.code).run().catch(()=>{})}
  await this.save();this.broadcastLobby()}
 async purge(){const S=this.S,t=Date.now();let next=0;
  for(const p of Object.values(S.players)){if(this.conn(p.pid)){delete p.off;continue}p.off=p.off||t;if(t-p.off>=GRACE){await this.drop(p);if(!this.S)return}else next=Math.min(next||1e15,p.off+GRACE)}
  if(this.S)await this.st.storage.setAlarm(next?next+100:Math.max(Date.now()+1000,S.created+LOBBY_TTL))}
 async afterDrop(){this.broadcastLobby();await this.load();const S=this.S;if(!S)return;
  if(S.phase==='lobby'){const p=Object.values(S.players).find(x=>!this.conn(x.pid)&&!x.off);for(const x of Object.values(S.players))if(!this.conn(x.pid)&&!x.off)x.off=Date.now();await this.save();await this.st.storage.setAlarm(Date.now()+GRACE+200)}
  if(S.phase==='playing'&&S.qPhase==='ask')await this.checkAll();
  if(S.phase==='playing'&&!Object.keys(S.players).some(k=>this.conn(k))){/* all gone: keep state for recovery until alarm */}}
 revealMsg(){const S=this.S,q=S.qs[S.qi];return{t:'reveal',i:S.qi,ans:q.ans??null,opt:q.opt??null,res:Object.values(S.players).map(p=>({pid:p.pid,ok:!!p.ans[S.qi]?.ok,pts:p.ans[S.qi]?.pts||0,a:p.ans[S.qi]?.a??null,score:p.score})),next:S.nextAt}}
 async reveal(){const S=this.S;S.qPhase='reveal';S.nextAt=Date.now()+PAUSE;await this.save();await this.st.storage.setAlarm(S.nextAt);this.all(this.revealMsg())}
 async alarm(){await this.load();const S=this.S;if(!S)return;const now=Date.now();
  if(S.phase==='playing'){if(S.qPhase==='cd'){if(now>=S.cdEnd)await this.nextQ();else await this.st.storage.setAlarm(S.cdEnd+50)}else if(S.qPhase==='ask'&&now>=S.qEnd)await this.reveal();else if(S.qPhase==='ask')await this.aiTick(now);else if(S.qPhase==='reveal'&&now>=S.nextAt)await this.nextQ();else await this.st.storage.setAlarm((S.qPhase==='ask'?S.qEnd:S.nextAt)+100)}
  else if(S.phase==='lobby'){await this.purge();if(!this.S)return;if(now-S.created>LOBBY_TTL){await this.env.DB.prepare("UPDATE rooms SET status='closed' WHERE code=? AND status='open'").bind(S.cfg.code).run().catch(()=>{});await this.st.storage.deleteAll();this.S=null}}
  else if(S.phase==='done'){await this.st.storage.deleteAll();this.S=null}}
 async finish(){const S=this.S,ps=Object.values(S.players).sort((a,b)=>b.score-a.score||b.correct-a.correct);
  let place=0,prev=null;const rank=ps.map((p,i)=>{if(!prev||p.score!==prev.score||p.correct!==prev.correct)place=i+1;prev=p;return{pid:p.pid,name:p.name,avatar:p.avatar,score:p.score,correct:p.correct,place}});
  let winner=rank[0]&&rank.filter(r=>r.place===1).length===1?rank[0].pid:null;
  let teams=null,winnerTeam=null;if(S.cfg.team){teams={A:{score:0,correct:0,pids:[]},B:{score:0,correct:0,pids:[]}};for(const p of ps)if(teams[p.team]){const t=teams[p.team];t.score+=p.score;t.correct+=p.correct;t.pids.push(p.pid)}winnerTeam=teams.A.score>teams.B.score?'A':teams.B.score>teams.A.score?'B':null;winner=null;for(const r of rank){const q=S.players[r.pid];r.team=q.team;r.ai=q.ai?1:0;r.lv=q.lv||0}}
  S.phase='done';S.qPhase='';S.final={t:'final',rank,winner,teams,winnerTeam,rounds:S.qs.length,stats:ps.map(p=>({pid:p.pid,correct:p.correct,avgMs:Math.round(Object.values(p.ans).reduce((a,x)=>a+x.ms,0)/Math.max(1,Object.keys(p.ans).length))}))};
  await this.save();
  try{await(S.cfg.team?this.persistTeam(rank):this.persist(rank,winner))}catch(e){console.error('persist',e&&e.message)}
  this.all(S.final);
  await this.st.storage.setAlarm(Date.now()+30*60e3)}
 tally(){const S=this.S,t={};for(const[pid,m]of Object.entries(S.votes||{}))if(S.players[pid]&&!S.players[pid].ai)t[m]=(t[m]||0)+1;return t}
 pickMode(){const S=this.S,t=this.tally(),mx=Math.max(0,...Object.values(t));if(!mx)return S.cfg.mode;const top=Object.keys(t).filter(k=>t[k]===mx),ow=Object.values(S.players).find(p=>p.uid===S.owner),ov=ow&&S.votes&&S.votes[ow.pid];return top.length===1?top[0]:top.includes(ov)?ov:top[Math.floor(Math.random()*top.length)]}
 assignTeam(p){const lay=this.S.cfg.team;if(!lay)return;const used=t=>this.humans().filter(x=>x.team===t&&x.pid!==p.pid).length,fa=lay.A.h-used('A'),fb=lay.B.h-used('B');p.team=fa<=0&&fb<=0?null:fa>=fb?'A':'B'}
 applyLay(lay){const S=this.S;S.cfg.team=lay;S.cfg.max=Math.max(1,lay.A.h+lay.B.h);S.aiNm=S.aiNm||{};
  for(const k of Object.keys(S.players))if(S.players[k].ai)delete S.players[k];
  const used=new Set(Object.values(S.players).map(p=>String(p.name||'').toLowerCase()));
  for(const t of['A','B'])lay[t].ai.forEach((lv,i)=>{const key=t+i;let nm=S.aiNm[key];if(!nm||used.has(nm.toLowerCase()))nm=S.aiNm[key]=AI.genName(used);used.add(nm.toLowerCase());const pid='ai'+key;S.players[pid]={pid,ai:1,uid:null,name:nm,avatar:'ai'+lv,lv,team:t,ready:true,score:0,correct:0,ans:{}}});
  for(const t of['A','B']){const hs=this.humans().filter(p=>p.team===t);hs.slice(lay[t].h).forEach(p=>{p.team=null})}
  for(const p of this.humans())if(!p.team)this.assignTeam(p)}
 async lobbyMsg(p,ws,m){const S=this.S,own=p.uid===S.owner;
  if(m.t==='vote'){if(!MODES.includes(m.m))return;S.votes=S.votes||{};S.votes[p.pid]=m.m}
  else if(m.t==='team'){if(!S.cfg.team||(m.v!=='A'&&m.v!=='B'))return;const lay=S.cfg.team,used=this.humans().filter(x=>x.team===m.v&&x.pid!==p.pid).length;if(used>=lay[m.v].h)return this.send(ws,{t:'err',e:'team_full'});p.team=m.v}
  else if(m.t==='lay'){if(!own||!m.lay)return;const out={};let hs=0;for(const t of['A','B']){const x=m.lay[t];if(!x)return;const h=x.h|0,ai=Array.isArray(x.ai)?x.ai.map(v=>v|0):[];if(h<0||h>5||ai.length>5||ai.some(v=>v<1||v>5)||h+ai.length<1||h+ai.length>5)return this.send(ws,{t:'err',e:'bad_lay'});out[t]={h,ai};hs+=h}
   if(hs<1||hs>10)return this.send(ws,{t:'err',e:'bad_lay'});this.applyLay(out)}
  else if(m.t==='reroll'){if(!own||!S.cfg.team)return;const a=S.players[m.pid];if(!a||!a.ai)return;const key=a.pid.slice(2),used=new Set(Object.values(S.players).map(x=>String(x.name).toLowerCase()));a.name=S.aiNm[key]=AI.genName(used)}
  await this.save();this.broadcastLobby();await this.maybeAuto()}
 nextDue(){const S=this.S;let d=S.qEnd+300;for(const[pid,pl]of Object.entries(S.plan||{}))if(!S.players[pid]?.ans[S.qi]&&pl.at<d)d=pl.at;return Math.max(d,Date.now()+20)}
 async aiTick(now){const S=this.S,q=S.qs[S.qi];let did=false;
  for(const[pid,pl]of Object.entries(S.plan||{})){const a=S.players[pid];if(!a||a.ans[S.qi]||pl.at>now+15)continue;
   const tot=this.qSecs(q)*1000,left=Math.max(0,S.qEnd-pl.at);let ok=false,pts=0;
   if(q.pub.type==='route'){const len=pl.dec.path?checkRoute(q,pl.dec.path):null;ok=len!=null;pts=ok?Math.max(20,100-15*(len-q.opt))+Math.round(30*left/tot):0}
   else{ok=pl.dec.a===q.ans;pts=ok?100+Math.round(50*left/tot):0}
   a.ans[S.qi]={ok,pts,ms:Math.min(tot,pl.ms),a:q.pub.type==='route'?null:pl.dec.a};a.score+=pts;if(ok)a.correct++;did=true}
  if(did){await this.save();this.all({t:'prog',i:S.qi,answered:Object.values(S.players).filter(x=>x.ans[S.qi]).map(x=>x.pid)});await this.checkAll()}
  if(S.qPhase==='ask')await this.st.storage.setAlarm(this.nextDue())}
 async persistTeam(rank){const S=this.S,DB=this.env.DB,now=Date.now(),cfg=S.cfg,hum=Object.values(S.players).filter(p=>!p.ai);
  const r=await DB.prepare('INSERT INTO matches(room,mode,rounds,secs,players,winner,started,finished) VALUES(?,?,?,?,?,?,?,?)').bind(cfg.code,cfg.mode,S.qs.length,cfg.secs,rank.length,null,S.started,now).run();const mid=r.meta.last_row_id,st=[];
  for(const p of hum){const rk=rank.find(x=>x.pid===p.pid);st.push(DB.prepare('INSERT INTO match_players(match_id,user_id,score,correct,place) VALUES(?,?,?,?,?)').bind(mid,p.uid,p.score,p.correct,rk.place));
   for(const[q,a]of Object.entries(p.ans))st.push(DB.prepare('INSERT INTO match_answers(match_id,user_id,q,ok,ms,pts) VALUES(?,?,?,?,?,?)').bind(mid,p.uid,+q,a.ok?1:0,a.ms,a.pts));
   st.push(DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,?,?)").bind(p.uid,'first_match',now))}
  st.push(DB.prepare("UPDATE rooms SET status='done' WHERE code=?").bind(cfg.code));await DB.batch(st)}
 async persist(rank,winner){const S=this.S,DB=this.env.DB,now=Date.now(),cfg=S.cfg;
  const wuid=winner?S.players[winner].uid:null;
  const r=await DB.prepare('INSERT INTO matches(room,mode,rounds,secs,players,winner,started,finished) VALUES(?,?,?,?,?,?,?,?)').bind(cfg.code,cfg.mode,S.qs.length,cfg.secs,rank.length,wuid,S.started,now).run();
  const mid=r.meta.last_row_id,st=[];
  for(const p of Object.values(S.players)){const rk=rank.find(x=>x.pid===p.pid);
   st.push(DB.prepare('INSERT INTO match_players(match_id,user_id,score,correct,place) VALUES(?,?,?,?,?)').bind(mid,p.uid,p.score,p.correct,rk.place));
   for(const[q,a]of Object.entries(p.ans))st.push(DB.prepare('INSERT INTO match_answers(match_id,user_id,q,ok,ms,pts) VALUES(?,?,?,?,?,?)').bind(mid,p.uid,+q,a.ok?1:0,a.ms,a.pts));
   for(const md of new Set([cfg.mode,'all']))st.push(DB.prepare('INSERT INTO leaderboard_entries(user_id,mode,games,wins,points) VALUES(?,?,1,?,?) ON CONFLICT(user_id,mode) DO UPDATE SET games=games+1,wins=wins+excluded.wins,points=points+excluded.points').bind(p.uid,md,rk.place===1&&winner?1:0,p.score));
   if(rk.place===1&&winner)st.push(DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,?,?)").bind(p.uid,'first_win',now));
   if(p.correct===S.qs.length&&S.qs.length>=5)st.push(DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,?,?)").bind(p.uid,'perfect',now));
   st.push(DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,?,?)").bind(p.uid,'first_match',now));
   if(Object.keys(S.players).length>=3)st.push(DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,?,?)").bind(p.uid,'party',now))}
  st.push(DB.prepare("UPDATE rooms SET status='done' WHERE code=?").bind(cfg.code));
  for(let i=0;i<st.length;i+=200)await DB.batch(st.slice(i,i+200));
  for(const p of Object.values(S.players)){const w=await DB.prepare("SELECT wins FROM leaderboard_entries WHERE user_id=? AND mode='all'").bind(p.uid).first();if(w&&w.wins>=10)await DB.prepare("INSERT OR IGNORE INTO achievements(user_id,key,created) VALUES(?,?,?)").bind(p.uid,'wins10',now).run()}}
}
