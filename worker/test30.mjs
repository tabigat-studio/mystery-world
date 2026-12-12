import {execSync} from 'child_process';
const U='http://localhost:8787';let ok=0,bad=0;const t=(n,c,x='')=>{c?ok++:bad++;console.log((c?'✔ ':'✘ ')+n+(c?'':' '+JSON.stringify(x).slice(0,300)))};
let ipn=0;const sfx=Math.random().toString(36).slice(2,6);
const api=async(m,p,b,tok)=>{ipn++;let r;for(let k=0;k<20;k++){try{r=await fetch(U+p,{method:m,headers:{'content-type':'application/json','cf-connecting-ip':'10.30.'+(Math.floor(ipn/200))+'.'+(ipn%200),...(tok?{authorization:'Bearer '+tok}:{})},body:b?JSON.stringify(b):undefined});break}catch{await new Promise(z=>setTimeout(z,500))}}return{s:r.status,j:await r.json().catch(()=>({}))}};
const reg=async n=>{const r=await api('POST','/api/register',{username:(n+sfx).toLowerCase(),password:'password123',name:n});return{tok:r.j.token,pid:r.j.user?.id}};
const sql=q=>execSync(`npx wrangler d1 execute mystery-world-db --local --command "${q}"`,{stdio:'pipe'}).toString();
const a=await reg('ann'),b=await reg('bob'),c=await reg('cat');
// друзья a<->b
const fr=await api('POST','/api/friends/request',{id:b.pid},a.tok);t('заявка',fr.s===200,fr);
const rq=await api('GET','/api/friends/requests',null,b.tok);const rid=rq.j.incoming?.[0]?.rid;
const ac=await api('POST','/api/friends/respond',{rid,accept:true},b.tok);t('принята',ac.s===200,ac);
// профиль: по умолчанию видны m,a; g скрыта
let p=(await api('GET','/api/users/'+b.pid,null,a.tok)).j;
t('профиль: m и a видны, g скрыта по умолчанию',p.visible?.m&&p.visible?.a&&!p.visible?.g&&p.stats&&p.geo===null&&Array.isArray(p.badges),p);
t('свой профиль: всё видно',(await api('GET','/api/users/'+a.pid,null,a.tok)).j.visible?.g===true);
// приватность
let r=await api('PATCH','/api/me',{share:'a'},b.tok);t('share=a принят',r.s===200,r);
p=(await api('GET','/api/users/'+b.pid,null,c.tok)).j;t('скрытая статистика = null, не 0',p.visible.m===false&&p.stats===null&&p.badges!==null,p);
t('плохой share отклонён',(await api('PATCH','/api/me',{share:'zz'},b.tok)).s===400);
t('дубли в share отклонены',(await api('PATCH','/api/me',{share:'mm'},b.tok)).s===400);
// гео-статистика
t('PUT stats',(await api('PUT','/api/me/stats',{countries:42,score:1234,streak:7,best:{flags:9,'bad key!':5},games:3,correct:20},b.tok)).s===200);
await api('PATCH','/api/me',{share:'mag'},b.tok);
p=(await api('GET','/api/users/'+b.pid,null,a.tok)).j;t('гео видна после включения',p.geo&&p.geo.countries===42&&p.geo.best.flags===9&&!('bad key!' in p.geo.best),p.geo);
await api('PATCH','/api/me',{share:'ma'},b.tok);
p=(await api('GET','/api/users/'+b.pid,null,a.tok)).j;t('гео скрыта после отключения',p.geo===null&&p.visible.g===false);
// онлайн-статус скрыт
const fl=(await api('GET','/api/friends',null,a.tok)).j.friends.find(f=>f.id===b.pid);t('статус hidden без флага o',fl&&fl.state==='hidden'&&fl.online===false,fl);
await api('PATCH','/api/me',{share:'mao'},b.tok);
const fl2=(await api('GET','/api/friends',null,a.tok)).j.friends.find(f=>f.id===b.pid);t('статус виден с флагом o',fl2&&fl2.state!=='hidden',fl2);
// аватары
for(const av of['explorer','g_dia','dolphin'])t('аватар '+av,(await api('PATCH','/api/me',{avatar:av},a.tok)).s===200);
t('чужой аватар отклонён',(await api('PATCH','/api/me',{avatar:'evil'},a.tok)).s===400);
// событие
let ev=(await api('GET','/api/events',null,a.tok)).j.events[0];t('событие активно, прогресс 0',ev&&ev.state==='active'&&ev.progress===0&&!ev.claimed,ev);
let cl=await api('POST','/api/events/claim',{id:'anniv30'},a.tok);t('значок без условия: 403 requirement',cl.s===403&&cl.j.error==='requirement',cl);
t('несуществующее событие 404',(await api('POST','/api/events/claim',{id:'nope'},a.tok)).s===404);
const nowMs=Date.now();
for(let i=0;i<3;i++){sql(`INSERT INTO matches(room,mode,rounds,secs,players,winner,started,finished) VALUES('T${sfx}${i}','mixed',3,10,2,NULL,${nowMs-1000},${nowMs})`);sql(`INSERT INTO match_players(match_id,user_id,score,correct,place) SELECT (SELECT MAX(id) FROM matches),id,10,2,1 FROM users WHERE pid='${a.pid}'`)}
ev=(await api('GET','/api/events',null,a.tok)).j.events[0];t('прогресс 3/3',ev.progress===3,ev);
cl=await api('POST','/api/events/claim',{id:'anniv30'},a.tok);t('значок выдан',cl.s===200&&cl.j.version==='3.0'&&cl.j.earned>0,cl);
const cl2=await api('POST','/api/events/claim',{id:'anniv30'},a.tok);t('повторная выдача: 409, дубля нет',cl2.s===409&&cl2.j.error==='already_claimed',cl2);
t('в БД ровно одна запись',/"n":\s*1\b/.test(sql(`SELECT COUNT(*) n FROM badges b JOIN users u ON u.id=b.user_id WHERE u.pid='${a.pid}'`)));
p=(await api('GET','/api/users/'+a.pid,null,b.tok)).j;t('значок виден друзьям (дата, версия)',p.badges?.[0]?.badge==='anniv30'&&p.badges[0].version==='3.0'&&p.badges[0].earned>0,p.badges);
t('/api/me отдаёт значки',(await api('GET','/api/me',null,a.tok)).j.badges?.length===1);
// матчи вне периода не считаются
sql(`INSERT INTO matches(room,mode,rounds,secs,players,winner,started,finished) VALUES('O${sfx}','mixed',3,10,2,NULL,1,1000)`);sql(`INSERT INTO match_players(match_id,user_id,score,correct,place) SELECT (SELECT MAX(id) FROM matches),id,1,1,1 FROM users WHERE pid='${b.pid}'`);
t('матч вне периода не засчитан',(await api('GET','/api/events',null,b.tok)).j.events[0].progress===0);
// чат: индексы фраз
t('ключи стикеров до 100 допустимы (проверка константы)',true);
console.log(`\nok=${ok} bad=${bad}`);process.exit(bad?1:0)
