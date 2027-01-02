// Bounded acyclic edge replacement/root mutation; host model only.
import assert from 'node:assert/strict';
const N=4, ALL=(1<<N)-1, bit=i=>1<<i;
const init={live:ALL,roots:ALL,edges:[-1,-1,-1,-1],refs:[1,1,1,1]};
function reachable(s){let r=s.roots;for(;;){let next=r;for(let i=0;i<N;i++)if((r&bit(i))&&s.edges[i]>=0)next|=bit(s.edges[i]);if(next===r)return r;r=next;}}
function verify(s){assert.equal(s.live,reachable(s));assert.equal(s.roots&~s.live,0);const counts=Array(N).fill(0);for(let i=0;i<N;i++){const e=s.edges[i];if(!(s.live&bit(i))){assert.equal(e,-1);continue;}if(s.roots&bit(i))counts[i]++;if(e>=0){assert.ok(e<i&&(s.live&bit(e)));counts[e]++;}}assert.deepEqual(s.refs,counts);}
function change(s,op,mutant=''){
  const t={...s,edges:s.edges.slice(),refs:s.refs.slice()};const work=[];
  const dec=i=>{assert.ok(t.refs[i]>0);if(--t.refs[i]===0)work.push(i);};
  const inc=i=>{assert.ok(t.live&bit(i));t.refs[i]++;};
  if(op.kind==='drop'){t.roots&=~bit(op.i);dec(op.i);}
  else if(op.kind==='root'){t.roots|=bit(op.i);inc(op.i);}
  else {const prev=t.edges[op.i];if(op.target===prev)return t;
    if(op.target>=0&&mutant!=='omit_increment')inc(op.target);
    t.edges[op.i]=op.target;
    if(prev>=0&&mutant!=='omit_old_decrement')dec(prev);
  }
  while(work.length){const i=work.pop(),e=t.edges[i];assert.ok(t.live&bit(i));t.live&=~bit(i);t.edges[i]=-1;if(e>=0&&mutant!=='omit_cascade')dec(e);}
  return t;
}
function* operations(s){for(let i=0;i<N;i++)if(s.live&bit(i)){
  yield {kind:s.roots&bit(i)?'drop':'root',i};
  for(let target=-1;target<i;target++)if(target<0||(s.live&bit(target)))yield {kind:'store',i,target};
}}
const q=[init],seen=new Set([JSON.stringify(init)]);let transitions=0,replacements=0;const witnesses={omit_increment:0,omit_old_decrement:0,omit_cascade:0};
for(let k=0;k<q.length;k++){const s=q[k];verify(s);for(const op of operations(s)){
  const t=change(s,op);verify(t);transitions++;if(op.kind==='store'&&s.edges[op.i]>=0&&op.target>=0&&s.edges[op.i]!==op.target)replacements++;
  const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push(t);}
  for(const m of Object.keys(witnesses)){try{verify(change(s,op,m));}catch{witnesses[m]++;}}
}}
assert.ok(replacements>0);for(const n of Object.values(witnesses))assert.ok(n>0);
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,transitions,replacements,witnesses}));
