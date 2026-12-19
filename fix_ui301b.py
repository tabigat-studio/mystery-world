import re,base64,io,sys
from PIL import Image
import numpy as np
p=sys.argv[1]
s=open(p,encoding='utf-8').read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:60],s.count(a))
    s=s.replace(a,b)
# 1. intro logo: luminance->alpha PNG
m=re.search(r'(\.tabi\{width:min\(86vw,520px\);aspect-ratio:900/282;background:url\()data:image/jpeg;base64,([A-Za-z0-9+/=]+)\)',s)
im=np.asarray(Image.open(io.BytesIO(base64.b64decode(m.group(2)))).convert('RGB')).astype(float)
a=im.max(axis=2); a=np.clip((a-52)*255/(200-52),0,255)
rgb=np.where(a[...,None]>0,im*255/np.maximum(a[...,None],1),0).clip(0,255)
out=np.dstack([rgb,a]).astype('uint8')
b=io.BytesIO();Image.fromarray(out,'RGBA').save(b,'PNG',optimize=True)
png=base64.b64encode(b.getvalue()).decode()
s=s.replace(m.group(0),m.group(1)+'data:image/png;base64,'+png+')')
rep('.tabi{mix-blend-mode:lighten}','.tabi{mix-blend-mode:normal}')

# 4. scroll padding so sticky header / tab bar never hide scrolled-to content
rep('@media(max-width:520px){.anv{','html{scroll-padding-top:84px;scroll-padding-bottom:108px}[role=status],.answer,button.primary{scroll-margin:84px 0 108px}\nmain .stgh[hidden],main .stgb[hidden]{display:none!important}#stgbar{position:relative!important;top:auto!important;background:transparent!important;backdrop-filter:none!important}body[data-theme=light] #stgq{background:#fff!important;color:#0b1736!important;border:1.5px solid #8fb0dd!important}body[data-theme=light] #stgn{color:#0b1736}\n@media(max-width:420px){#tabbar{grid-template-columns:repeat(6,auto)!important;justify-content:space-around;padding-left:2px;padding-right:2px}#tabbar button{padding-left:2px;padding-right:2px}#tabbar button span{overflow:visible;text-overflow:clip}}\n@media(max-width:520px){.anv{')
# 5a. AI arena: pause local timers while exit dialog is open
rep("const aiAt=(ms,f)=>{const t=setTimeout(f,ms);AIS.timers.push(t);return t};",
"const aiAt=(ms,f)=>{const o={f,due:Date.now()+ms};o.t=setTimeout(()=>{o.done=1;f()},ms);AIS.timers.push(o.t);(AIS.tl||(AIS.tl=[])).push(o);return o.t};"
"const aiPause=()=>{if(!MPR.ai||AIS.pausedAt)return;AIS.pausedAt=Date.now();for(const o of AIS.tl||[])if(!o.done){clearTimeout(o.t);o.rem=Math.max(0,o.due-AIS.pausedAt)}};"
"const aiResume=()=>{if(!AIS.pausedAt)return;const d=Date.now()-AIS.pausedAt;AIS.pausedAt=0;const G=AIS.G;if(G&&G.phase==='ask'){G.start+=d;G.end+=d}if(MPR.q&&MPR.q.end)MPR.q.end+=d;for(const o of AIS.tl||[])if(!o.done&&o.rem!=null){o.due=Date.now()+o.rem;o.t=setTimeout(()=>{o.done=1;o.f()},o.rem);AIS.timers.push(o.t);o.rem=null}};")
rep("const aiClear=()=>{AIS.timers.forEach(clearTimeout);AIS.timers=[]};","const aiClear=()=>{AIS.timers.forEach(clearTimeout);AIS.timers=[];AIS.tl=[];AIS.pausedAt=0};")
rep(" mpLeave();aiClear();\n const me={pid:'me'"," mpLeave();aiClear();\n const me={pid:'me'")
rep("aiEmit({t:'start',cd:3000,now:Date.now()});aiAt(3000,()=>aiNext(G,cfg))}","AIS.G=G;aiEmit({t:'start',cd:3000,now:Date.now()});aiAt(3000,()=>aiNext(G,cfg))}")
rep("leave:()=>confirmUI('Выйти из матча?',()=>{mpLeave();mpHome()},()=>mpQuestion())});\n mpPick=null;if(route){MPR.path=[x.a];mpRoute()}",
"leave:()=>{aiPause();confirmUI('Выйти из матча?'+(MPR.ai?' Пока открыт этот вопрос, время на паузе.':' Онлайн-матч идёт на сервере: время вопроса продолжает идти.'),()=>{mpLeave();mpHome()},()=>{aiResume();mpQuestion()})}});\n const same=MPR.pq===q.i;MPR.pq=q.i;if(!same)mpPick=null;if(route){if(!same||!MPR.path.length)MPR.path=[x.a];mpRoute()}")
# 5b. highlight Мульти tab on every multiplayer screen
rep('</body>','''<script>
(()=>{const RX=/Мультиплеер|Онлайн-игра|Комната|Играть против ИИ|Командный матч|Друзья|Приглашени|История матчей|Профиль игрока|Таблица лидеров|Лидеры|Рейтинг|Турнир|Арена/;let last=false;
const fix=()=>{const m=document.querySelector('#app main');const bar=document.getElementById('tabbar');if(!m||!bar)return;
 const h=(m.querySelector('header h1,header h2,header')?.innerText||'').replace(/[←\\n]/g,' ').trim();
 if(h==='Подтверждение'){if(!last)return}else last=RX.test(h);
 if(!last||!bar.querySelector('[data-tab=mp]'))return;
 bar.querySelectorAll('button').forEach(b=>{const on=b.dataset.tab==='mp';if(b.classList.contains('on')!==on)b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 if(h==='Подтверждение'&&bar.hidden){bar.hidden=false;document.body.classList.add('tabs')}};
const a=document.getElementById('app');if(a)new MutationObserver(()=>setTimeout(fix,0)).observe(a,{childList:true,subtree:true})})();
</script></body>''')

# ---- P2: hints, best, football score
import re as _re
def rx(pat,repl,cnt=1,flags=_re.S):
    global s
    s2,n=_re.subn(pat,repl,s,flags=flags)
    assert n==cnt,(pat[:60],n)
    s=s2
# chains hint: no auto-insert, visible and really deducted
rep("<button data-a=\"hint\">💡 Подсказать страну (−15)</button>","<button data-a=\"hint\">💡 Подсказка: буква страны (−15 очков)</button>")
rep("hint:()=>{if(run.done)return;const o=nextOptions(run);if(!o.length)return;const known=o.filter(i=>EASY.includes(i)),i=rnd(known.length?known:o);run.hints++;run.chain.push(i);run.msg='💡 Добавлена подходящая страна.';chainFinish(run)},",
"hint:()=>{if(run.done)return;const o=nextOptions(run);if(!o.length)return;let hh=run.hintFor;if(!hh||hh.n!==run.chain.length){const known=o.filter(i=>EASY.includes(i)),i=rnd(known.length?known:o);hh=run.hintFor={n:run.chain.length,l:DB[i].country[0]};run.hints=(run.hints||0)+1}run.msg='💡 Подходит страна на букву «'+hh.l+'». Штраф за подсказку: −15 очков (всего −'+15*run.hints+').';x(S);chainPlay()},")
rep("<p class=\"hud\">Звеньев: ${run.chain.length}/5 · Ошибки: ${run.mistakes}</p>","<p class=\"hud\">Звеньев: ${run.chain.length}/5 · Ошибки: ${run.mistakes} · Подсказки: ${run.hints||0}${run.hints?' (−'+15*run.hints+' очков)':''}</p>")
rep("`<p>Очки: ${run.score}</p>`,'Новая цепочка'","`<p>Очки: ${run.score}</p>${run.hints?`<p class=\"hud\">Штраф за подсказки: −${15*run.hints}</p>`:''}`,'Новая цепочка'")
rep("\\nОсновные режимы¦Hauptmodi¦Main modes¦Modalità principali¦Modes principaux","\\nОсновные режимы¦Hauptmodi¦Main modes¦Modalità principali¦Modes principaux\\nПодсказка (−25 очков)¦Hinweis (−25 Punkte)¦Hint (−25 points)¦Indizio (−25 punti)¦Indice (−25 points)\\nЕщё подсказка (−25 очков)¦Noch ein Hinweis (−25 Punkte)¦Another hint (−25 points)¦Un altro indizio (−25 punti)¦Un autre indice (−25 points)\\nПодсказка (−15 очков)¦Hinweis (−15 Punkte)¦Hint (−15 points)¦Indizio (−15 punti)¦Indice (−15 points)\\nПодсказка (−10 очков)¦Hinweis (−10 Punkte)¦Hint (−10 points)¦Indizio (−10 punti)¦Indice (−10 points)\\nПодсказка (−5 очков)¦Hinweis (−5 Punkte)¦Hint (−5 points)¦Indizio (−5 punti)¦Indice (−5 points)\\nПодсказка (бесплатно)¦Hinweis (kostenlos)¦Hint (free)¦Indizio (gratis)¦Indice (gratuit)\\nПодсказка: буква страны (−15 очков)¦Hinweis: Anfangsbuchstabe (−15 Punkte)¦Hint: first letter (−15 points)¦Indizio: prima lettera (−15 punti)¦Indice : première lettre (−15 points)\\nНе знаю: открыть следующую улику (−20 очков)¦Weiß nicht: nächsten Hinweis öffnen (−20 Punkte)¦Don't know: reveal next clue (−20 points)¦Non so: mostra il prossimo indizio (−20 punti)¦Je ne sais pas : révéler l'indice suivant (−20 points)")
# unified labels
rx(r"(💡 Подсказка) \(меньше очков\)(?=</button>['`]:''\}\$\{done\?.{0,260}?\{hint:\(\)=>\{q\.shown\+\+;x\(S\);round\(mode)", r"\1 (−10 очков)")
rx(r"(💡 Подсказка) \(меньше очков\)(?=</button>['`]:''\}\$\{done\?.{0,260}?\{hint:\(\)=>\{q\.shown\+\+;x\(S\);campPlay)", r"\1 (−5 очков)")
rep("Подсказка (−25)</button>","Подсказка (−25 очков)</button>",1) if s.count("Подсказка (−25)</button>")==1 else None
rep("Ещё подсказка (−25)</button>","Ещё подсказка (−25 очков)</button>")
rep("<button data-a=\"hint\">💡 Подсказка (−15)</button>","<button data-a=\"hint\">💡 Подсказка (−15 очков)</button>")
rep("<button data-a=\"skip\">Не знаю: открыть следующую улику (−20)</button>","<button data-a=\"skip\">Не знаю: открыть следующую улику (−20 очков)</button>")
rx(r"(<button data-a=\"hint\">💡 Подсказка)(</button>':''\}\$\{done\?`<button class=\"primary\" data-a=\"next\">\$\{run\.i===2\?'Завершить этап':'Дальше →'\}</button>`:''\}<button data-a=\"back\">К маршрутам)", r"\1 (−10 очков)\2")
rx(r"(<button data-a=\"hint\">💡 Подсказка)(</button>':''\}\$\{done\?`<button class=\"primary\" data-a=\"next\">\$\{good\?'Дальше →':'Новое задание'\}</button>`:''\}<button data-a=\"back\">Выйти \(прогресс сохранён\)</button>`,\s+\{back:(?:rexpLobby|worldLobby))", r"\1 (бесплатно)\2")
rx(r"(<button data-a=\"hint\">💡 Подсказка)(</button>':''\}\$\{done\?`\$\{good\?regionHTML)", r"\1 (бесплатно)\2")
# best score updates immediately in classic modes
rep("S.score+=g,o+=g,d.mode===`riddle`&&m===1&&(S.sharp=!0)","S.score+=g,o+=g,i===void 0&&(S.best[e]=Math.max(S.best[e]||0,o)),d.mode===`riddle`&&m===1&&(S.sharp=!0)")
# football: score and best update right after answering
rep("try{award('football',ok,p,null,false,'football')}catch(e){}","try{award('football',ok,p,null,false,'football')}catch(e){}\n {const sm=document.querySelector('.fbq>small');if(sm)sm.textContent=`${mpT('Вопрос')} ${r.i+1} / ${r.qs.length} · ${mpT('Очки')}: ${r.pts}`;S.best.football=Math.max(S.best.football||0,r.pts)}")

# 18. fit tab bar labels (long translations)
rep("const a=document.getElementById('app');if(a)new MutationObserver(()=>setTimeout(fix,0)).observe(a,{childList:true,subtree:true})})();",
"const a=document.getElementById('app');if(a)new MutationObserver(()=>setTimeout(fix,0)).observe(a,{childList:true,subtree:true})})();\n(()=>{const fit=()=>{const bar=document.getElementById('tabbar');if(!bar)return;bar.querySelectorAll('button span').forEach(sp=>{sp.style.fontSize='';sp.title=sp.textContent;let f=parseFloat(getComputedStyle(sp).fontSize)||10;while(sp.scrollWidth>sp.clientWidth+0.5&&f>6.8){f-=.3;sp.style.fontSize=f+'px'}})};let t;const q=()=>{clearTimeout(t);t=setTimeout(fit,60)};addEventListener('resize',q);const bar=document.getElementById('tabbar');if(bar)new MutationObserver(q).observe(bar,{childList:true,subtree:true,characterData:true});q()})();")

open(p,'w',encoding='utf-8').write(s)
print('ok',len(png))
