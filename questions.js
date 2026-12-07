import G from './geo.js';
export const MODES=['country','capital','flag','quiz','route','mixed'];
const ri=n=>Math.floor(Math.random()*n),pick=a=>a[ri(a.length)];
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=ri(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const IX=Object.fromEntries(G.ids.map((id,i)=>[id,i]));
const area=id=>G.a[IX[id]],cont=id=>G.c[IX[id]],land=id=>G.l[IX[id]];
const distract=(id,n=3)=>{const same=G.ids.filter(i=>i!==id&&cont(i)===cont(id)),other=G.ids.filter(i=>i!==id);const o=shuf(same).slice(0,n);while(o.length<n){const c=pick(other);if(!o.includes(c))o.push(c)}return o};
export function bfs(a,ban){const d={[a]:0},q=[a];for(let h=0;h<q.length;h++){const u=q[h];for(const v of G.adj[u]||[])if(!(v in d)){d[v]=d[u]+1;q.push(v)}}return d}
export const optLen=(a,b)=>(bfs(a)[b]??-1)+1;
const SIMPLE=['photo','capital','flag','continent','area','landlocked','neighbor'];
function one(t){
 if(t==='photo'||t==='capital'||t==='flag'){const s=pick(G.ids);return{pub:{type:t,s,o:shuf([s,...distract(s)])},ans:s}}
 if(t==='continent'){const s=pick(G.ids);return{pub:{type:t,s,o:[0,1,2,3,4,5]},ans:cont(s)}}
 if(t==='area'){for(;;){const o=shuf(G.ids).slice(0,4),m=[...o].sort((x,y)=>area(y)-area(x));if(area(m[0])>area(m[1])*1.3)return{pub:{type:t,o},ans:m[0]}}}
 if(t==='landlocked'){const ll=pick(G.ids.filter(land)),o=shuf([ll,...shuf(G.ids.filter(i=>!land(i))).slice(0,3)]);return{pub:{type:t,o},ans:ll}}
 if(t==='neighbor'){for(;;){const s=pick(G.ids),nb=(G.adj[s]||[]).filter(x=>!G.adj[s].includes(x)||true);if(!nb.length)continue;const a=pick(nb),far=shuf(G.ids.filter(i=>i!==s&&!nb.includes(i))).slice(0,3);return{pub:{type:t,s,o:shuf([a,...far])},ans:a}}}
 if(t==='route'){for(let n=0;n<200;n++){const a=pick(G.ids),d=bfs(a),c=Object.keys(d).filter(k=>d[k]>=3&&d[k]<=5);if(c.length){const b=pick(c);return{pub:{type:t,a,b},opt:d[b]+1}}}}
 return one('photo')}
export function makeQuestions(mode,n){const out=[];for(let i=0;i<n;i++){const t=mode==='country'?'photo':mode==='capital'?'capital':mode==='flag'?'flag':mode==='route'?'route':mode==='quiz'?pick(['continent','area','landlocked','neighbor']):pick(SIMPLE);out.push(one(t))}return out}
export function checkRoute(q,path){if(!Array.isArray(path)||path.length<2||path.length>40)return null;const{a,b}=q.pub;if(path[0]!==a||path.at(-1)!==b)return null;const seen=new Set();for(let i=0;i<path.length;i++){const p=path[i];if(typeof p!=='string'||!(p in IX)||seen.has(p))return null;seen.add(p);if(i&&!G.adj[path[i-1]].includes(p))return null}return path.length}
