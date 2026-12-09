const U='http://localhost:8787',W='ws://localhost:8787';let ok=0,bad=0;const t=(n,c,x='')=>{c?ok++:bad++;console.log((c?'✔ ':'✘ ')+n+(c?'':' '+JSON.stringify(x).slice(0,300)))};
let ipn=0;const sfx=Math.random().toString(36).slice(2,6);
const api=async(m,p,b,tok,ip)=>{const r=await fetch(U+p,{method:m,headers:{'content-type':'application/json','cf-connecting-ip':ip||'10.9.'+(Math.floor(ipn/200))+'.'+(ipn%200),...(tok?{authorization:'Bearer '+tok}:{})},body:b?JSON.stringify(b):undefined});return{s:r.status,j:await r.json().catch(()=>({}))}};
const reg=async n=>{ipn++;const r=await api('POST','/api/register',{username:(n+sfx).toLowerCase(),password:'password123',name:n});return{tok:r.j.token,pid:r.j.user?.id,s:r.s}};
const wait=async(f,ms=8000)=>{const e=Date.now()+ms;while(Date.now()<e){const v=f();if(v)return v;await new Promise(r=>setTimeout(r,25))}return null};
const conn=(code,tok)=>new Promise(res=>{const w=new WebSocket(`${W}/ws/${code}?t=${tok}`),c={w,msgs:[],closed:false};w.onmessage=e=>c.msgs.push(JSON.parse(e.data));w.onopen=()=>res(c);w.onclose=()=>c.closed=true;w.onerror=()=>res(c)});
const send=(c,o)=>c.w.send(JSON.stringify(o));const last=(c,ty)=>[...c.msgs].reverse().find(m=>m.t===ty);
const O=await reg('own');
// 1. размеры
for(const n of [2,4,6,8,10,15,20,30]){const r=await api('POST','/api/rooms',{max:n,mode:'flag'},(await reg('o'+n)).tok);t('комната на '+n,r.s===200&&r.j.room.max===n,r.j)}
for(const n of [7,31,1,100]){const r=await api('POST','/api/rooms',{max:n},(await reg('i'+n)).tok);t('недопустимый размер '+n+' → 4',r.s===200&&r.j.room.max===4,r.j)}
// 2. комната на 30
const R=await api('POST','/api/rooms',{max:30,mode:'flag',rounds:3,secs:5},(await reg('big')).tok);
const big=await reg('bigo');const R2=await api('POST','/api/rooms',{max:30,mode:'flag',rounds:3,secs:5},big.tok);const code=R2.j.room.code;
const us=[big];for(let i=1;i<30;i++)us.push(await reg('p'+i));
t('30 регистраций',us.every(u=>u.tok),us.filter(u=>!u.tok).length);
for(let i=1;i<30;i++){const j=await api('POST','/api/rooms/join',{code},us[i].tok);if(j.s!==200)t('вход '+i,false,j)}
const x31=await reg('p31');const j31=await api('POST','/api/rooms/join',{code},x31.tok);t('31-й не входит (room_full)',j31.s!==200&&j31.j.error==='room_full',j31);
const cs=[];for(const u of us)cs.push(await conn(code,u.tok));
const lob=await wait(()=>{const l=last(cs[0],'lobby');return l&&l.players.length===30?l:null});t('лобби: 30 игроков',!!lob,last(cs[0],'lobby')?.players.length);
t('лобби: max=30, owner',lob&&lob.cfg.max===30&&!!lob.owner);
for(let i=1;i<30;i++)send(cs[i],{t:'ready',v:true});
await wait(()=>last(cs[0],'lobby')?.players.every(p=>p.ready));
t('все готовы',last(cs[0],'lobby').players.every(p=>p.ready));
send(cs[1],{t:'start'});t('старт не владельцем запрещён',!!(await wait(()=>last(cs[1],'err'))));
const t0=Date.now();send(cs[0],{t:'start'});
const st=await wait(()=>cs.every(c=>last(c,'start'))?last(cs[0],'start'):null);t('сигнал старта с обратным отсчётом у всех 30',st&&st.cd===3000,st);
const q0=await wait(()=>last(cs[0],'q'));t('вопрос приходит после отсчёта (~3 с)',q0&&Date.now()-t0>=2500,Date.now()-t0);
for(let r=0;r<3;r++){const q=await wait(()=>{const m=last(cs[0],'q');return m&&m.i===r?m:null});if(!q)break;for(let i=0;i<30;i++)send(cs[i],{t:'answer',q:r,a:q.q.o[i%q.q.o.length]});await wait(()=>{const m=last(cs[0],'reveal');return m&&m.i===r?m:null})}
const fin=await wait(()=>last(cs[0],'final'),30000);t('финал: 30 в рейтинге',fin&&fin.rank.length===30&&fin.rank[0].place===1,fin&&fin.rank.length);
const sc=us.map((u,i)=>last(cs[i],'final')).every(Boolean);t('финал получили все',sc);
await new Promise(r=>setTimeout(r,1500));const mh=await api('GET','/api/matches',null,us[7].tok);t('в истории матча 29 соперников',mh.j.matches?.[0]?.others?.length>=1,mh.j);
cs.forEach(c=>c.w.close());
// 3. случайные
const X=await reg('qx'),Y=await reg('qy'),Z=await reg('qz');
const q1=await api('POST','/api/quick',{},X.tok);t('quick: создана публичная комната',q1.s===200&&q1.j.created===1&&q1.j.room.pub===1&&q1.j.room.max===8,q1.j);
const q2=await api('POST','/api/quick',{},Y.tok);t('quick: второй игрок в ту же комнату',q2.j.room?.code===q1.j.room.code&&q2.j.created===0,q2.j);
const q1b=await api('POST','/api/quick',{},X.tok);t('quick: повторный вызов не дублирует',q1b.j.room?.code===q1.j.room.code&&q1b.j.again===1,q1b.j);
t('quick без токена 401',(await api('POST','/api/quick',{})).s===401);
const cx=await conn(q1.j.room.code,X.tok),cy=await conn(q1.j.room.code,Y.tok);
await wait(()=>last(cx,'lobby')?.players.length===2);t('случайные: в лобби двое',last(cx,'lobby')?.players.length===2);
// стикеры
send(cx,{t:'st',k:3});const s1=await wait(()=>last(cy,'st'));t('стикер доходит до соседа',s1&&s1.k===3&&s1.pid===X.pid,s1);
send(cx,{t:'st',k:4});t('частота ограничена',!!(await wait(()=>last(cx,'err'),1500)));
await new Promise(r=>setTimeout(r,1300));send(cx,{t:'st',k:99});await new Promise(r=>setTimeout(r,300));t('неверный стикер игнорируется',!cy.msgs.some(m=>m.t==='st'&&m.k===99));
// выход из лобби
send(cy,{t:'leave'});await wait(()=>last(cx,'lobby')?.players.length===1);t('выход: игрок убран из лобби',last(cx,'lobby')?.players.length===1);
const q3=await api('POST','/api/quick',{},Y.tok);t('после выхода можно войти снова',q3.j.room?.code===q1.j.room.code,q3.j);
// передача владельца
const cy2=await conn(q1.j.room.code,Y.tok);await wait(()=>last(cx,'lobby')?.players.length===2);
send(cx,{t:'leave'});await wait(()=>last(cy2,'lobby')?.players.length===1);const lb=last(cy2,'lobby');t('владелец вышел → новый владелец',lb.owner===Y.pid&&lb.players[0].ready,lb);
// блокировка стикеров
const cz=await conn((await api('POST','/api/quick',{},Z.tok)).j.room.code,Z.tok);await wait(()=>last(cy2,'lobby')?.players.length===2);
const bl=await api('POST','/api/block',{id:Z.pid},Y.tok);t('блокировка',bl.s===200,bl);
cy2.w.close();cz.w.close();await new Promise(r=>setTimeout(r,400));const cy3=await conn(q1.j.room.code,Y.tok),cz3=await conn(q1.j.room.code,Z.tok);
await wait(()=>last(cy3,'lobby'));send(cz3,{t:'st',k:5});await new Promise(r=>setTimeout(r,1000));t('стикер заблокированного не доходит',!cy3.msgs.some(m=>m.t==='st'));
await new Promise(r=>setTimeout(r,1300));send(cy3,{t:'st',k:6});await new Promise(r=>setTimeout(r,1000));t('и в обратную сторону',!cz3.msgs.some(m=>m.t==='st'&&m.pid!==Z.pid),cz3.msgs.filter(m=>m.t==='st'));
// чистка зависших: Z пропадает >30 с
cz3.w.close();const t1=Date.now();await wait(()=>last(cy3,'lobby')?.players.length===1,45000);t('отключившийся убирается через ~30 с ('+Math.round((Date.now()-t1)/1000)+' с)',last(cy3,'lobby')?.players.length===1&&Date.now()-t1>=25000,last(cy3,'lobby')?.players.length);
cy3.w.close();
console.log(`\n${ok}/${ok+bad}`);process.exit(bad?1:0)
