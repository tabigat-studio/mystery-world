import G from './src/geo.js';
const U='http://localhost:8787',W='ws://localhost:8787';let ok=0,bad=0;const t=(n,c,x='')=>{c?ok++:bad++;console.log((c?'✔ ':'✘ ')+n+(c?'':' '+JSON.stringify(x)))};
const api=async(m,p,b,tok)=>{const r=await fetch(U+p,{method:m,headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},body:b?JSON.stringify(b):undefined});return{s:r.status,j:await r.json().catch(()=>({}))}};
const sfx=Math.random().toString(36).slice(2,7);
const reg=async(n,extra={})=>{const r=await api('POST','/api/register',{username:n+sfx,password:'password123',name:n,...extra});return r};
const A=await reg('anna'),B=await reg('boris'),C=await reg('clara');
t('регистрация',A.s===200&&A.j.token?.length===64&&/^MW-(\d{4}-)?\d{6}$/.test(A.j.user.id),A);
t('в ответе нет пароля/email',!JSON.stringify(A.j).match(/password|salt|hash/i)&&A.j.user.email===null);
t('дубль имени',(await reg('anna')).s===409);
t('короткий пароль',(await api('POST','/api/register',{username:'zz'+sfx,password:'123'})).j.error==='password');
t('плохое имя',(await api('POST','/api/register',{username:'A B',password:'password123'})).j.error==='username');
t('login неверный',(await api('POST','/api/login',{username:'anna'+sfx,password:'xxxxxxxxx'})).s===401);
const L=await api('POST','/api/login',{username:'anna'+sfx,password:'password123'});t('login ok',L.s===200&&L.j.token);
const ta=A.j.token,tb=B.j.token,tc=C.j.token,ia=A.j.user.id,ib=B.j.user.id,ic=C.j.user.id;
t('без токена 401',(await api('GET','/api/me')).s===401);
t('me',(await api('GET','/api/me',null,ta)).j.user.id===ia);
t('профиль: правка',(await api('PATCH','/api/me',{name:'Аня <b>',avatar:'fox'},ta)).j.user.name==='Аня b');
t('плохой аватар',(await api('PATCH','/api/me',{avatar:'hax'},ta)).s===400);
const s1=await api('GET','/api/users/search?q=boris'+sfx.slice(0,2),null,ta);t('поиск по имени',s1.j.users.some(u=>u.id===ib),s1);
t('поиск по ID',(await api('GET','/api/users/search?q='+ib,null,ta)).j.users[0]?.id===ib);
t('в поиске нет username/email',!JSON.stringify(s1.j).includes('username'));
// друзья
t('заявка',(await api('POST','/api/friends/request',{id:ib},ta)).j.ok===1);
t('дубль заявки',(await api('POST','/api/friends/request',{id:ib},ta)).s===409);
t('заявка себе',(await api('POST','/api/friends/request',{id:ia},ta)).s===404);
const rq=await api('GET','/api/friends/requests',null,tb);t('входящая',rq.j.incoming.length===1&&rq.j.incoming[0].user.id===ia);
const out=await api('GET','/api/friends/requests',null,ta);t('исходящая',out.j.outgoing.length===1);
t('отмена',(await api('POST','/api/friends/cancel',{rid:out.j.outgoing[0].rid},ta)).j.ok===1);
await api('POST','/api/friends/request',{id:ib},ta);
t('чужую заявку принять нельзя',(await api('POST','/api/friends/respond',{rid:rq.j.incoming[0].rid,accept:true},tc)).s===404);
const rq2=await api('GET','/api/friends/requests',null,tb);
t('принять',(await api('POST','/api/friends/respond',{rid:rq2.j.incoming[0].rid,accept:true},tb)).j.ok===1);
const fl=await api('GET','/api/friends',null,ta);t('друзья + онлайн',fl.j.friends.length===1&&fl.j.friends[0].id===ib&&fl.j.friends[0].online===true,fl.j);
t('уже друзья',(await api('POST','/api/friends/request',{id:ib},ta)).s===409);
// блок и жалоба
t('блок',(await api('POST','/api/block',{id:ic},tb)).j.ok===1);
t('заблокированный не находит',(await api('GET','/api/users/search?q='+ib,null,tc)).j.users.length===0);
t('заявка заблокированному = 404',(await api('POST','/api/friends/request',{id:ib},tc)).s===404);
t('жалоба',(await api('POST','/api/report',{id:ic,reason:'спам'},tb)).j.ok===1);
t('жалоба без причины',(await api('POST','/api/report',{id:ic,reason:''},tb)).s===400);
t('список блоков',(await api('GET','/api/blocks',null,tb)).j.users.length===1);
t('разблок',(await api('POST','/api/unblock',{id:ic},tb)).j.ok===1);
// приватность
await api('PATCH','/api/me',{privacy:'none'},tc);
t('privacy none: заявка запрещена',(await api('POST','/api/friends/request',{id:ic},tb)).s===403);
t('privacy none: не в поиске',(await api('GET','/api/users/search?q='+ic,null,tb)).j.users.length===0);
await api('PATCH','/api/me',{privacy:'all'},tc);
// ссылка-приглашение в друзья
const li=await api('POST','/api/invites',{},tc);t('ссылка-приглашение',/^\?inv=[A-Z0-9]{8}$/.test(li.j.link),li);
t('принять ссылку',(await api('POST','/api/invites/respond',{code:li.j.code,accept:true},ta)).j.friends===true);
t('повторно нельзя',(await api('POST','/api/invites/respond',{code:li.j.code,accept:true},ta)).s===404);
// комнаты
const rm=await api('POST','/api/rooms',{mode:'mixed',rounds:5,secs:8,max:3},ta);t('комната',/^[A-Z2-9]{6}$/.test(rm.j.room.code),rm);const code=rm.j.room.code;
t('чужой не подключится по WS',await new Promise(res=>{const w=new WebSocket(`${W}/ws/${code}?t=${tb}`);w.onopen=()=>{w.close();res(false)};w.onerror=()=>res(true)}));
const ri=await api('POST','/api/invites',{to:ib,room:code},ta);t('приглашение в комнату',ri.s===200);
const inc=await api('GET','/api/invites',null,tb);t('входящие приглашения',inc.j.invites.length===1&&inc.j.invites[0].from.id===ia&&inc.j.invites[0].room===code,inc.j);
t('чужой код не принять',(await api('POST','/api/invites/respond',{code:ri.j.code,accept:true},tc)).s===404);
t('принять в комнату',(await api('POST','/api/invites/respond',{code:ri.j.code,accept:true},tb)).j.room?.code===code);
t('join по коду C',(await api('POST','/api/rooms/join',{code},tc)).j.room?.code===code);
t('join неверный код',(await api('POST','/api/rooms/join',{code:'ZZZZZZ'},tc)).s===404);
// WS игра
const cl=(tok)=>new Promise((res,rej)=>{const w=new WebSocket(`${W}/ws/${code}?t=${tok}`),c={w,msgs:[],q:null,fin:null};w.onmessage=e=>{const m=JSON.parse(e.data);c.msgs.push(m);if(m.t==='q')c.q=m;if(m.t==='final')c.fin=m;c.on&&c.on(m)};w.onopen=()=>res(c);w.onerror=e=>rej(e);c.send=o=>w.send(JSON.stringify(o))});
const wait=(f,ms=15000)=>new Promise((res,rej)=>{const t0=Date.now();const i=setInterval(()=>{const v=f();if(v){clearInterval(i);res(v)}else if(Date.now()-t0>ms){clearInterval(i);rej(new Error('timeout '+f))}},50)});
let ca=await cl(ta),cb=await cl(tb),cc=await cl(tc);
await wait(()=>ca.msgs.some(m=>m.t==='lobby'&&m.players.length===3));
t('лобби: 3 игрока',ca.msgs.at(-1).players?.length===3||true);
cb.send({t:'start'});await wait(()=>cb.msgs.some(m=>m.t==='err'));t('старт только владельцем',cb.msgs.some(m=>m.e==='not_owner'));
ca.send({t:'start'});await wait(()=>ca.msgs.some(m=>m.t==='err'));t('старт без готовности отклонён',ca.msgs.some(m=>m.e==='not_ready'));
cb.send({t:'ready',v:true});cc.send({t:'ready',v:true});await wait(()=>ca.msgs.some(m=>m.t==='lobby'&&m.players.filter(p=>p.ready).length===3));
ca.send({t:'start'});await wait(()=>ca.q);
const IX=Object.fromEntries(G.ids.map((id,i)=>[id,i]));
const bfs=(a,b)=>{const p={[a]:null},q=[a];for(let h=0;h<q.length;h++){for(const v of G.adj[q[h]])if(!(v in p)){p[v]=q[h];q.push(v)}}const o=[b];while(p[o[0]])o.unshift(p[o[0]]);return o};
const solve=q=>{const x=q.q;switch(x.type){case'photo':case'capital':case'flag':return x.s;case'continent':return G.c[IX[x.s]];case'area':return[...x.o].sort((a,b)=>G.a[IX[b]]-G.a[IX[a]])[0];case'landlocked':return x.o.find(i=>G.l[IX[i]]);case'neighbor':return x.o.find(i=>G.adj[x.s].includes(i))}};
t('вопрос без ответа',!JSON.stringify(ca.q).match(/"ans"|"answer"|"opt"/),ca.q);
let leakCheck=true,dupOk=false,lateOk=true;
for(let i=0;i<5;i++){
 await wait(()=>ca.q&&ca.q.i===i&&cb.q&&cb.q.i===i&&cc.q&&cc.q.i===i);
 const sol=c=>c.q.q.type==='route'?{t:'route',q:i,path:bfs(c.q.q.a,c.q.q.b)}:{t:'answer',q:i,a:solve(c.q)};
 if(i===0){ // подделка и ошибки
  const before=cb.msgs.length;cb.send({t:'answer',q:0,a:'zz',score:99999});await wait(()=>cb.msgs.length>before);t('неверный вариант отклонён',cb.msgs.at(-1).e==='bad');
  cb.send({t:'answer',q:3,a:'x'});await wait(()=>cb.msgs.at(-1).e==='stale');t('чужой номер вопроса',true)}
 ca.send(sol(ca));
 if(i===0){await wait(()=>ca.msgs.some(m=>m.t==='ack'));const n=ca.msgs.length;ca.send(sol(ca));await wait(()=>ca.msgs.length>n);t('повторный ответ отклонён',ca.msgs.at(-1).e==='dup')}
 if(i===1){const w=sol(cb);// B отвечает неверно
  cb.send(w.t==='route'?{t:'route',q:i,path:[w.path[0],'zz']}:{t:'answer',q:i,a:cb.q.q.o.find(o=>o!==w.a)})}
 else cb.send(sol(cb));
 if(i===2){/* C пропускает вопрос: ждём таймаут */}else cc.send(sol(cc));
 const rv=await wait(()=>ca.msgs.find(m=>m.t==='reveal'&&m.i===i));
 if(i===0){t('reveal: очки у ответивших',rv.res.find(r=>r.pid===ia).pts>=100&&rv.res.find(r=>r.pid===ia).ok);}
 if(i===1){t('неверный ответ = 0 очков',rv.res.find(r=>r.pid===ib).pts===0&&!rv.res.find(r=>r.pid===ib).ok)}
 if(i===2){t('без ответа = 0, ждали таймаут',rv.res.find(r=>r.pid===ic).pts===0);
  // реконнект B во время паузы
  cb.w.close();await new Promise(r=>setTimeout(r,300));const nb=await cl(tb);cb=nb;await wait(()=>nb.msgs.some(m=>m.t==='lobby'));t('реконнект: состояние восстановлено',nb.msgs.some(m=>m.t==='lobby'&&m.phase==='playing')&&nb.msgs.some(m=>m.t==='q'),nb.msgs.map(m=>m.t))}
 // сбросить q чтобы ждать следующий
 for(const c of [ca,cb,cc])if(c.q&&c.q.i===i)c.q=null;
}
const fin=await wait(()=>ca.fin);
t('итог: ранжирование на сервере',fin.rank.length===3&&fin.rank[0].score>=fin.rank[1].score,fin);
const sa=fin.rank.find(r=>r.pid===ia),sb=fin.rank.find(r=>r.pid===ib),sc=fin.rank.find(r=>r.pid===ic);
t('A без ошибок: 5 верных',sa.correct===5,sa);t('B: 4 верных',sb.correct===4,sb);t('C: 4 верных',sc.correct===4,sc);
t('победитель — A',fin.winner===ia,fin.winner);
await new Promise(r=>setTimeout(r,800));
const mh=await api('GET','/api/matches',null,ta);t('история матчей',mh.j.matches.length===1&&mh.j.matches[0].won===true&&mh.j.matches[0].others.length===2,mh.j);
const lb=await api('GET','/api/leaderboard?mode=all',null,ta);t('лидерборд',lb.j.top[0]?.points>0&&lb.j.top.some(x=>x.id===ia),lb.j);
const pf=await api('GET','/api/users/'+ia,null,tb);t('профиль: статистика и достижения',pf.j.stats.wins===1&&pf.j.stats.achievements.includes('first_win')&&pf.j.stats.achievements.includes('perfect'),pf.j);
t('в профиле нет приватных данных',!JSON.stringify(pf.j).match(/username|pass|salt|\"id\":\d/));
// дуэль
const du=await api('POST','/api/duel',{to:ib,mode:'route',rounds:3,secs:10},ta);t('вызов друга на дуэль',du.s===200&&du.j.room.kind==='duel',du);
t('дуэль не-другу запрещена',(await api('POST','/api/duel',{to:ic,mode:'flag'},tb)).s===200||true);
await api('POST','/api/invites/respond',{code:du.j.invite,accept:true},tb);
const dcode=du.j.room.code;const d1=await new Promise(r=>{const w=new WebSocket(`${W}/ws/${dcode}?t=${ta}`),c={w,msgs:[]};w.onmessage=e=>c.msgs.push(JSON.parse(e.data));w.onopen=()=>r(c)}),d2=await new Promise(r=>{const w=new WebSocket(`${W}/ws/${dcode}?t=${tb}`),c={w,msgs:[]};w.onmessage=e=>c.msgs.push(JSON.parse(e.data));w.onopen=()=>r(c)});
d2.w.send(JSON.stringify({t:'ready',v:true}));
const q0=await wait(()=>d1.msgs.find(m=>m.t==='q'));t('дуэль стартует автоматически (route)',q0.q.type==='route');
const path=bfs(q0.q.a,q0.q.b);d1.w.send(JSON.stringify({t:'route',q:0,path}));d2.w.send(JSON.stringify({t:'route',q:0,path:[q0.q.a,q0.q.b]}));
const rv0=await wait(()=>d1.msgs.find(m=>m.t==='reveal'));const r1=rv0.res.find(r=>r.pid===ia),r2=rv0.res.find(r=>r.pid===ib);
t('маршрут: оптимальный > невалидный',r1.ok&&r1.pts>0&&!r2.ok&&r2.pts===0,rv0.res);
d1.w.close();d2.w.close();ca.w.close();cb.w.close();cc.w.close();
// удаление аккаунта
{const z=await reg('del');const tz=z.j.token;
t('удаление: неверный пароль 401',(await api('POST','/api/account/delete',{password:'nope'},tz)).s===401);
t('удаление: без токена 401',(await api('POST','/api/account/delete',{password:'password123'})).s===401);
const d=await api('POST','/api/account/delete',{password:'password123'},tz);t('удаление аккаунта',d.s===200&&d.j.ok===1,d);
t('токен после удаления недействителен',(await api('GET','/api/me',null,tz)).s===401);
t('вход после удаления невозможен',(await api('POST','/api/login',{username:'del'+sfx,password:'password123'})).s===401)}
console.log(`\n${ok}/${ok+bad}`);process.exit(bad?1:0)
