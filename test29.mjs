const U='http://localhost:8787',W='ws://localhost:8787';let ok=0,bad=0;const t=(n,c,x='')=>{c?ok++:bad++;console.log((c?'✔ ':'✘ ')+n+(c?'':' '+JSON.stringify(x).slice(0,300)))};
let ipn=0;const sfx=Math.random().toString(36).slice(2,6);
const api=async(m,p,b,tok)=>{ipn++;const r=await fetch(U+p,{method:m,headers:{'content-type':'application/json','cf-connecting-ip':'10.29.'+(Math.floor(ipn/200))+'.'+(ipn%200),...(tok?{authorization:'Bearer '+tok}:{})},body:b?JSON.stringify(b):undefined});return{s:r.status,j:await r.json().catch(()=>({}))}};
const reg=async n=>{const r=await api('POST','/api/register',{username:(n+sfx).toLowerCase(),password:'password123',name:n});return{tok:r.j.token,pid:r.j.user?.id}};
const wait=async(f,ms=8000)=>{const e=Date.now()+ms;while(Date.now()<e){const v=f();if(v)return v;await new Promise(r=>setTimeout(r,25))}return null};
const conn=(code,tok)=>new Promise(res=>{const w=new WebSocket(`${W}/ws/${code}?t=${tok}`),c={w,msgs:[],closed:false};w.onmessage=e=>c.msgs.push(JSON.parse(e.data));w.onopen=()=>res(c);w.onclose=()=>c.closed=true;w.onerror=()=>res(c)});
const send=(c,o)=>c.w.send(JSON.stringify(o));const last=(c,ty)=>[...c.msgs].reverse().find(m=>m.t===ty);
async function scenario(name,lay,nh,opts={}){
 console.log('--- '+name);
 const us=[];for(let i=0;i<nh;i++)us.push(await reg('h'+(++ipn%97)+'x'+i));
 const R=await api('POST','/api/rooms',{max:nh<=2?2:nh<=4?4:6,mode:'mixed',rounds:3,secs:6},us[0].tok);if(!R.j.room){console.log('ROOM FAIL',R.s,JSON.stringify(R.j));process.exit(1)}const code=R.j.room.code;
 const cs=[await conn(code,us[0].tok)];
 send(cs[0],{t:'lay',lay});
 const lob=await wait(()=>{const l=last(cs[0],'lobby');return l&&l.cfg.team?l:null});
 t(name+': раскладка принята',!!lob,last(cs[0],'lobby'));
 const nAI=lay.A.ai.length+lay.B.ai.length;
 t(name+': ИИ в лобби '+nAI,lob.players.filter(p=>p.ai).length===nAI);
 const ais=lob.players.filter(p=>p.ai);t(name+': у ИИ уникальные имена',new Set(ais.map(p=>p.name.toLowerCase())).size===ais.length&&ais.every(p=>p.name),ais.map(p=>p.name));
 t(name+': аватар ИИ = его уровень',ais.every(p=>p.avatar==='ai'+p.lv),ais.map(p=>p.avatar+p.lv));
 for(let i=1;i<nh;i++){const j=await api('POST','/api/rooms/join',{code},us[i].tok);if(j.s!==200)t('вход '+i,false,j);cs.push(await conn(code,us[i].tok))}
 await wait(()=>last(cs[0],'lobby')?.players.filter(p=>!p.ai).length===nh);
 let L=last(cs[0],'lobby');
 t(name+': все люди распределены по командам',L.players.filter(p=>!p.ai).every(p=>p.team==='A'||p.team==='B'),L.players.map(p=>p.team));
 const cnt=t=>L.players.filter(p=>!p.ai&&p.team===t).length;t(name+': людей по слотам A/B',cnt('A')<=lay.A.h&&cnt('B')<=lay.B.h,[cnt('A'),cnt('B')]);
 if(nh>1){send(cs[1],{t:'lay',lay:{A:{h:1,ai:[]},B:{h:1,ai:[]}}});await new Promise(r=>setTimeout(r,300));t(name+': не владелец не меняет раскладку',last(cs[0],'lobby').cfg.team.A.h===lay.A.h)}
 for(let i=1;i<nh;i++)send(cs[i],{t:'ready',v:true});
 /* голосование */
 send(cs[nh-1],{t:'vote',m:'flag'});send(cs[0],{t:'vote',m:'flag'});if(nh>2)send(cs[1],{t:'vote',m:'capital'});
 await wait(()=>last(cs[0],'lobby')?.votes?.flag>=2);L=last(cs[0],'lobby');t(name+': голоса учитываются',L.votes.flag>=1,L.votes);
 await new Promise(r=>setTimeout(r,300));
 send(cs[0],{t:'start'});
 const st=await wait(()=>last(cs[0],'start'));t(name+': старт',!!st,last(cs[0],'err'));
 if(!st)return;
 for(let r=0;r<3;r++){const q=await wait(()=>{const m=last(cs[0],'q');return m&&m.i===r?m:null},15000);if(!q){t(name+': вопрос '+r,false);break}
  if(r===0)t(name+': режим выбран голосованием (flag)',q.q.type==='flag',q.q.type);
  if(q.q.type==='route'){}else for(let i=0;i<nh;i++)send(cs[i],{t:'answer',q:r,a:q.q.o[i%q.q.o.length]});
  const rv=await wait(()=>{const m=last(cs[0],'reveal');return m&&m.i===r?m:null},20000);t(name+': раскрытие '+r+' с ИИ',!!rv&&rv.res.length===nh+nAI,rv&&rv.res.length);
  if(rv&&r===0){const ar=rv.res.filter(x=>x.pid.startsWith('ai'));t(name+': ИИ ответили (есть очки или ошибки)',ar.length===nAI)}}
 const fin=await wait(()=>last(cs[0],'final'),25000);t(name+': финал',!!fin,fin);
 if(!fin)return;
 const sum=tm=>fin.rank.filter(r=>r.team===tm).reduce((a,r)=>a+r.score,0);
 t(name+': очки команд = сумма участников',fin.teams&&fin.teams.A.score===sum('A')&&fin.teams.B.score===sum('B'),[fin.teams,sum('A'),sum('B')]);
 t(name+': победитель команды определён по сумме',fin.winnerTeam===(fin.teams.A.score>fin.teams.B.score?'A':fin.teams.B.score>fin.teams.A.score?'B':null));
 t(name+': в итогах отмечены ИИ',fin.rank.filter(r=>r.ai).length===nAI);
 const lb=await api('GET','/api/leaderboard?mode=all',null,us[0].tok);t(name+': рейтинг людей не изменился (ИИ-матч вне таблицы)',!(lb.j.rows||lb.j.top||[]).some(x=>x.id===us[0].pid&&x.games>0),lb.j);
 const hist=await api('GET','/api/matches',null,us[0].tok);t(name+': матч в истории игрока',hist.s===200&&(hist.j.matches||[]).length>=1,hist.j);
 cs.forEach(c=>c.w.close())}
await scenario('1 на 1 ИИ',{A:{h:1,ai:[]},B:{h:0,ai:[3]}},1);
await scenario('3 на 3 ИИ',{A:{h:3,ai:[]},B:{h:0,ai:[1,3,5]}},3);
await scenario('2+1ИИ против 2+2ИИ',{A:{h:2,ai:[2]},B:{h:2,ai:[4,5]}},4);
console.log(ok+' ok, '+bad+' bad');process.exit(bad?1:0);
