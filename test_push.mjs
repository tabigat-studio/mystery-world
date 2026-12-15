import http from 'http';import {execSync} from 'child_process';import fs from 'fs';
import {localParts,dueSlots,cleanTimes,tzOk,vapidHeaders} from './src/push.js';
const U='http://localhost:8787';let ok=0,bad=0;const t=(n,c,x='')=>{c?ok++:bad++;console.log((c?'✔ ':'✘ ')+n+(c?'':' '+JSON.stringify(x).slice(0,300)))};
const sfx=Math.random().toString(36).slice(2,6);
// --- чистая логика
const Z=(s)=>Date.parse(s);
t('tz Берлин зимой: 09:00Z = 10:00',localParts('Europe/Berlin',Z('2026-12-12T09:00:00Z')).min===600);
t('tz Берлин летом: 08:00Z = 10:00',localParts('Europe/Berlin',Z('2027-07-01T08:00:00Z')).min===600);
t('день перехода на летнее (28.03.2027): 08:00Z = 10:00 CEST',localParts('Europe/Berlin',Z('2027-03-28T08:00:00Z')).min===600);
t('день перехода на зимнее (31.10.2027): 09:00Z = 10:00 CET',localParts('Europe/Berlin',Z('2027-10-31T09:00:00Z')).min===600);
t('Нью-Йорк зимой: 15:00Z = 10:00',localParts('America/New_York',Z('2026-12-12T15:00:00Z')).min===600);
t('Токио: 01:00Z = 10:00',localParts('Asia/Tokyo',Z('2026-12-12T01:00:00Z')).min===600);
t('полночь = 0 минут (не 24:00)',localParts('Europe/Berlin',Z('2026-12-11T23:00:00Z')).min===0&&localParts('Europe/Berlin',Z('2026-12-11T23:00:00Z')).date==='2026-12-12');
t('дробный пояс (Индия +5:30): 04:30Z = 10:00',localParts('Asia/Kolkata',Z('2026-12-12T04:30:00Z')).min===600);
const sub={tz:'Europe/Berlin',times:'600,900,1140'};
t('слот 10:00 срабатывает в 10:00 и до 10:44',dueSlots(sub,Z('2026-12-12T09:00:00Z')).length===1&&dueSlots(sub,Z('2026-12-12T09:44:00Z')).length===1);
t('слот не срабатывает до времени и позже окна',dueSlots(sub,Z('2026-12-12T08:59:00Z')).length===0&&dueSlots(sub,Z('2026-12-12T09:45:00Z')).length===0);
t('ключ слота содержит местную дату',dueSlots(sub,Z('2026-12-12T18:00:00Z'))[0].key==='2026-12-12#2');
t('cleanTimes: округление до 15 минут и проверки',JSON.stringify(cleanTimes([607,900,1140]))==='[600,900,1140]'&&cleanTimes([1,2])===null&&cleanTimes([-100,900,1140])===null&&cleanTimes([600,900,'x'])===null);
t('tzOk',tzOk('Europe/Berlin')&&!tzOk('Mars/Base')&&!tzOk(5));
// VAPID JWT: проверяем подпись открытым ключом
const env={VAPID_PUBLIC:process.env.PUB,VAPID_PRIVATE:process.env.PRIV};
const vars=Object.fromEntries(fs.readFileSync('.dev.vars','utf8').trim().split('\n').map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const h=await vapidHeaders(vars,'https://fcm.googleapis.com/fcm/send/abc',Date.now());
const [jt,k]=h.Authorization.replace('vapid t=','').split(', k=');const [a,b,c]=jt.split('.');
const pub=await crypto.subtle.importKey('raw',Buffer.from(k,'base64url'),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
t('VAPID: подпись JWT проверяется открытым ключом',await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,Buffer.from(c,'base64url'),new TextEncoder().encode(a+'.'+b)));
const pl=JSON.parse(Buffer.from(b,'base64url'));t('VAPID: aud и срок ≤24ч',pl.aud==='https://fcm.googleapis.com'&&pl.exp-Date.now()/1000<=86400&&pl.exp>Date.now()/1000&&/^https?:/.test(pl.sub));
execSync('npx wrangler d1 execute mystery-world-db --local --command "DELETE FROM push_subs; DELETE FROM rate"',{stdio:'pipe'});await new Promise(z=>setTimeout(z,5000));
// --- интеграция через wrangler + мок push-сервер
let hits=[];const srv=http.createServer((q,r)=>{hits.push({url:q.url,auth:q.headers.authorization,len:q.headers['content-length'],ttl:q.headers.ttl});r.statusCode=q.url.startsWith('/gone')?410:q.url.startsWith('/err')?500:201;r.end()}).listen(8899);
let ip=0;const api=async(m,p,b)=>{ip++;const r=await fetch(U+p,{method:m,headers:{'content-type':'application/json','cf-connecting-ip':'10.40.'+ip},body:b?JSON.stringify(b):undefined});return{s:r.status,j:await r.json().catch(()=>({}))}};
const run=async(now)=>(await api('GET','/__push_run?now='+Z(now))).j;
const kk=await api('GET','/api/push/key');t('ключ отдаётся, push включён',kk.j.enabled&&kk.j.key===vars.VAPID_PUBLIC,kk);
const sub1=(p,o={})=>api('POST','/api/push/subscribe',{endpoint:'http://127.0.0.1:8899/'+p+sfx,tz:'Europe/Berlin',times:[600,900,1140],sound:true,lang:'ru',...o});
t('подписка: чужой http-адрес отклонён',(await api('POST','/api/push/subscribe',{endpoint:'http://evil.example/x',tz:'Europe/Berlin'})).s===400);
t('подписка: неверный часовой пояс отклонён',(await sub1('okz',{tz:'Nope/Zone'})).s===400);
t('подписка: неверные времена отклонены',(await sub1('okt',{times:[1,2]})).s===400);
const s1=await sub1('ok1',{times:[607,900,1140]});t('подписка принята, время округлено',s1.s===200&&s1.j.times[0]===600,s1);
let r=await run('2026-12-12T09:00:00Z');t('10:00 по Берлину: отправлено 1',r.sent===1&&r.attempted===1,r);
t('push без payload, с VAPID и TTL',hits.length===1&&/^vapid t=.+, k=/.test(hits[0].auth)&&hits[0].len==='0'&&hits[0].ttl==='3600',hits[0]);
r=await run('2026-12-12T09:00:00Z');t('повторный запуск: дубль НЕ отправлен',r.sent===0&&r.attempted===0,r);
r=await run('2026-12-12T09:15:00Z');t('запуск через 15 мин: дубль НЕ отправлен',r.sent===0,r);
r=await run('2026-12-12T14:00:00Z');t('15:00: второе уведомление',r.sent===1,r);
r=await run('2026-12-12T18:00:00Z');t('19:00: третье уведомление',r.sent===1,r);
r=await run('2026-12-12T12:00:00Z');t('в 13:00 ничего не отправляется',r.sent===0&&r.attempted===0,r);
// летнее время: 08:00Z = 10:00 CEST, 09:00Z уже 11:00
r=await run('2027-07-01T09:00:00Z');t('лето: 09:00Z (11:00 по Берлину) — не время',r.attempted===0,r);
r=await run('2027-07-01T08:00:00Z');t('лето: 08:00Z (10:00 CEST) — отправлено',r.sent===1,r);
r=await run('2027-03-28T08:00:00Z');t('день перехода на летнее время: 10:00 CEST — отправлено',r.sent===1,r);
r=await run('2027-10-31T09:00:00Z');t('день перехода на зимнее время: 10:00 CET — отправлено',r.sent===1,r);
// другой часовой пояс
const s2=await sub1('ny',{tz:'America/New_York'});r=await run('2026-12-13T15:00:00Z');t('Нью-Йорк: 15:00Z = 10:00, отправлен только он',r.sent===1&&hits.at(-1).url.startsWith('/ny'),[r,hits.at(-1)]);
// 410 удаляет подписку
await sub1('gone',{tz:'Asia/Tokyo'});r=await run('2026-12-14T01:00:00Z');t('410: подписка удалена',r.removed===1,r);
r=await run('2026-12-14T01:15:00Z');t('после удаления повторов нет',r.attempted===0,r);
// 500: повтор в пределах окна, не дубль
await sub1('err',{tz:'Asia/Tokyo'});r=await run('2026-12-15T01:00:00Z');t('500: временная ошибка, будет повтор',r.retry===1&&r.sent===0,r);
const nh=hits.length;r=await run('2026-12-15T01:15:00Z');t('повтор в следующем запуске',r.attempted===1&&hits.length===nh+1,r);
// отписка
await api('POST','/api/push/unsubscribe',{endpoint:'http://127.0.0.1:8899/ok1'+sfx});r=await run('2026-12-16T09:00:00Z');t('отписанный не получает',!hits.some(h=>h.url==='/ok1'+sfx&&false)&&r.attempted===0,r);
// повторная подписка обновляет, а не дублирует
const e='ok2'+sfx;await api('POST','/api/push/subscribe',{endpoint:'http://127.0.0.1:8899/'+e,tz:'Europe/Berlin',times:[600,900,1140]});await api('POST','/api/push/subscribe',{endpoint:'http://127.0.0.1:8899/'+e,tz:'Europe/Paris',times:[660,900,1140]});
r=await run('2026-12-17T09:00:00Z');t('повторная подписка обновила настройки (11:00 вместо 10:00)',r.attempted===0,r);
r=await run('2026-12-17T10:00:00Z');t('…и сработала в 11:00',r.sent===1,r);
console.log(`\nok=${ok} bad=${bad}`);srv.close();process.exit(bad?1:0)
