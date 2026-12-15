/* ИИ-соперники на сервере World Arena (правила и вероятности, не нейросеть). Решение принимается только по публичной части вопроса. */
import G from './geo.js';
const IX=Object.fromEntries(G.ids.map((id,i)=>[id,i]));
const EASY=new Set('fr it gb es de gr ru us cn jp eg br ca au in tr mx ar pt pl ua nl be at se no fi ch dk ie cz th kr za cu il ir iq sa ae'.split(' '));
const MID=new Set('hu ro bg rs hr sk si lt lv ee by md is lu mt cy al ba me mk ge am az kz uz kg tj tm mn np pk bd lk vn kh my sg id ph la mm af jo lb sy qa kw om ye ma dz tn ly sd et ke tz ng gh sn cm ao mg nz pe cl co ve ec bo py uy pa cr jm gt kp'.split(' '));
export const LV=[null,
 {n:1,pk:[.70,.38,.16],sig:.80,elim:.10,ropt:.30,rdet:.45,t:[.50,.92],cons:.12},
 {n:2,pk:[.88,.62,.34],sig:.55,elim:.25,ropt:.55,rdet:.35,t:[.35,.75],cons:.10},
 {n:3,pk:[.96,.82,.58],sig:.38,elim:.40,ropt:.75,rdet:.20,t:[.22,.55],cons:.08},
 {n:4,pk:[.985,.92,.78],sig:.25,elim:.55,ropt:.88,rdet:.10,t:[.14,.40],cons:.06},
 {n:5,pk:[.998,.97,.90],sig:.15,elim:.70,ropt:.96,rdet:.03,t:[.09,.28],cons:.04}];
const tier=id=>EASY.has(id)?0:MID.has(id)?1:2;
const rnd=()=>Math.random(),pick=a=>a[Math.floor(rnd()*a.length)];
const gauss=()=>{let u=0,v=0;while(!u)u=rnd();while(!v)v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
const adj=id=>G.adj[id]||[];
function path(a,b,ban){const prev={[a]:null},q=[a];for(let h=0;h<q.length;h++){const u=q[h];if(u===b)break;for(const v of adj(u))if(!(v in prev)&&!(ban&&ban.has(v))){prev[v]=u;q.push(v)}}if(!(b in prev))return null;const p=[];for(let c=b;c!==null;c=prev[c])p.unshift(c);return p}
export const mkForm=L=>1+(rnd()-.5)*2*L.cons;
const knows=(L,id,f)=>rnd()>=Math.min(.999,(1-L.pk[tier(id)])*f);
/* возвращает {a} или {path}; ничего не знает про правильный ответ и про ответы людей */
export function decide(L,pub,f){const T=pub.type,o=pub.o;
 if(T==='route'){const r=rnd();if(r<L.ropt)return{path:path(pub.a,pub.b)};if(r<L.ropt+L.rdet){const sp=path(pub.a,pub.b)||[],mid=sp.slice(1,-1);if(mid.length){const alt=path(pub.a,pub.b,new Set([pick(mid)]));if(alt)return{path:alt}}return{path:sp}}return{path:null}}
 if(T==='area'){let best=null,bv=-1;for(const c of o){const v=G.a[IX[c]]*Math.exp(gauss()*L.sig*f);if(v>bv){bv=v;best=c}}return{a:best}}
 if(T==='landlocked'){const yes=[],unk=[];for(const c of o){if(knows(L,c,f)){if(G.l[IX[c]])yes.push(c)}else unk.push(c)}return{a:yes.length?pick(yes):unk.length?pick(unk):pick(o)}}
 if(T==='continent'){return{a:knows(L,pub.s,f)?G.c[IX[pub.s]]:Math.floor(rnd()*6)}}
 if(T==='neighbor'){const nb=new Set(adj(pub.s));if(knows(L,pub.s,f)){const k=o.filter(c=>nb.has(c));if(k.length)return{a:k[0]}}
  const left=o.filter(c=>nb.has(c)||!(rnd()<L.elim*L.pk[tier(c)]));return{a:pick(left.length?left:o)}}
 if(knows(L,pub.s,f))return{a:pub.s};
 const left=o.filter(c=>c===pub.s||!(rnd()<L.elim*L.pk[tier(c)]));return{a:pick(left.length?left:o)}}
export function delay(L,pub,tot){const r=Math.pow(rnd(),1.3),t=pub.s?tier(pub.s):1,mult=pub.type==='route'?1.7:[1,1.15,1.35][t];
 return Math.max(1500,Math.round(tot*(L.t[0]+(L.t[1]-L.t[0])*r)*mult*(1+gauss()*.05)))}
/* генератор имён ИИ: международные имена, уникальные в комнате */
const FN='Alex Mira Kenji Lukas Sofia Noah Aiko Marco Elena Omar Nina Dario Yuki Ivan Lea Tomas Hana Felix Amara Leon Mei Oskar Zoe Rafael Anya Hugo Nadia Theo Ines Kai Lara Viktor Selma Jonas Aria Emil Dina Luca Maya Pavel Sara Niko Alma Jude Rosa Timur Vera Ravi'.split(' ');
const SX=['Nord','Atlas','Vega','Orion','Delta','Lynx','Pilot','Scout','Nova','Rover','Compass','Meridian','Polar','Summit','Voyager'];
export function genName(used){for(let i=0;i<60;i++){const f=pick(FN),r=rnd(),n=r<.35?f:r<.7?f+'_'+pick(SX):r<.9?f+Math.floor(10+rnd()*89):pick(SX)+'_'+f;if(!used.has(n.toLowerCase()))return n}return 'Bot'+Math.floor(rnd()*9999)}
