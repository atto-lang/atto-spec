// Bounded candidate retirement: snapshot version, carrier lease, roots and pins.
import assert from 'node:assert/strict';
const N=2, ALL=3, MAX=3, bit=i=>1<<i;
function closure(s, seed){let r=seed;for(;;){let next=r;for(let i=0;i<N;i++)if(r&bit(i))next|=s.e[i];if(next===r)return r;r=next;}}
function trial(s,c){const refs=[0,0];for(let i=0;i<N;i++){const x=bit(i);refs[i]+=Number(Boolean(s.r&x))+Number(Boolean(s.p&x));for(let j=0;j<N;j++)if(s.e[j]&x)refs[i]++;}for(let i=0;i<N;i++)if(c&bit(i))for(let j=0;j<N;j++)if((c&bit(j))&&(s.e[i]&bit(j)))refs[j]--;let protectedMask=0;const q=[];const shade=i=>{if((c&bit(i))&&!(protectedMask&bit(i))){protectedMask|=bit(i);q.push(i);}};for(let i=0;i<N;i++)if(refs[i]>0)shade(i);while(q.length){const i=q.pop();for(let j=0;j<N;j++)if(s.e[i]&bit(j))shade(j);}return c&~protectedMask;}
function* steps(s,m=''){
  if(!s.t)for(let c=1;c<=ALL;c++)if(!(c&~s.a))yield ['prepare',{...s,t:{c,d:trial(s,c),v:s.v,l:s.l}}];
  if(s.l<2)yield ['handoff',{...s,l:s.l+1}];
  if(s.t){const t=s.t;const valid=(m==='stale_version'||t.v===s.v)&&(m==='stale_lease'||t.l===s.l);
    if(valid&&s.v<MAX){const a=s.a&~t.d;yield ['commit',{...s,a,v:s.v+1,t:null,e:s.e.map((x,i)=>a&bit(i)?x&~t.d:0)}];}
    else yield ['reject',{...s,t:null}];}
  if(s.v===MAX)return;
  for(let i=0;i<N;i++){const x=bit(i);if(!(s.a&x))continue;
    // Abstract authorized root/pin publication, not a guest capability API.
    yield ['root',{...s,r:s.r^x,v:s.v+1}];
    yield ['pin',{...s,p:s.p^x,v:s.v+(m==='unversioned_pin'?0:1)}];
    for(let j=0;j<N;j++)if(s.a&bit(j)){const e=s.e.slice();e[i]^=bit(j);yield ['edge',{...s,e,v:s.v+1}];}
  }
}
function safe(s){return !(s.r&~s.a)&&!(s.p&~s.a)&&s.e.every((e,i)=>!(e&~s.a)&&((s.a&bit(i))||!e));}
function explore(m=''){
  const q=[],seen=new Set();let transitions=0,commits=0,rejects=0;
  const put=(s,trace)=>{const k=JSON.stringify(s);if(!seen.has(k)){seen.add(k);q.push([s,trace]);}};
  for(let e0=0;e0<=ALL;e0++)for(let e1=0;e1<=ALL;e1++)for(let r=0;r<=ALL;r++)for(let p=0;p<=ALL;p++)put({a:ALL,e:[e0,e1],r,p,v:0,l:1,t:null},[]);
  for(let k=0;k<q.length;k++){const [s,trace]=q[k];for(const [op,t] of steps(s,m)){transitions++;
    if(op==='reject')rejects++;
    if(op==='commit'){commits++;const d=s.a&~t.a;const expected=s.t.c&~closure(s,s.r|s.p|(s.a&~s.t.c));
      if(s.t.v!==s.v||s.t.l!==s.l||d!==expected||(d&closure(s,s.r|s.p)))return {mutant:m,rejected:true,trace:[...trace,op]};}
    if(!safe(t))return {mutant:m,rejected:true,trace:[...trace,op]};
    put(t,[...trace,op]);}}
  return {mutant:m,rejected:false,states:seen.size,transitions,commits,rejects};
}
const good=explore();assert.equal(good.rejected,false);assert.ok(good.commits&&good.rejects);
const mutants=['stale_version','stale_lease','unversioned_pin'].map(explore);for(const m of mutants)assert.equal(m.rejected,true);
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',good,mutants}));
