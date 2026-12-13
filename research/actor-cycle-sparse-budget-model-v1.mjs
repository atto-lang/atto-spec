// Host-only sparse traversal accounting. Immutable adjacency lists supplied as input.
import assert from 'node:assert/strict';
const N=3, ALL=7, bit=i=>1<<i;
function closure(e,r){for(;;){let t=r;for(let i=0;i<N;i++)if(r&bit(i))for(const j of e[i])t|=bit(j);if(t===r)return r;r=t;}}
function* units(e,r,p,c,out,mutant=''){
  const refs=[],queue=[];let marked=0;
  for(let i=0;i<N;i++){refs[i]=Number(Boolean(r&bit(i)))+Number(Boolean(p&bit(i)));yield 1;}
  for(let i=0;i<N;i++){yield 1;for(const j of e[i]){refs[j]++;yield 1;}}
  for(let i=0;i<N;i++){yield 1;if(c&bit(i))for(const j of e[i]){if(c&bit(j))refs[j]--;yield 1;}}
  const shade=i=>{if((c&bit(i))&&!(marked&bit(i))){marked|=bit(i);queue.push(i);}};
  for(let i=0;i<N;i++){if(refs[i]>0)shade(i);yield 1;}
  for(let h=0;h<queue.length;h++){yield 1;for(const j of e[queue[h]]){shade(j);yield mutant==='free_scan'?0:1;}}
  // Charge the final per-slot result materialization, not actual destruction.
  out.dead=0;for(let i=0;i<N;i++){if((c&bit(i))&&!(marked&bit(i)))out.dead|=bit(i);yield 1;}
}
function run(e,r,p,c,budget,mutant=''){
  const out={},it=units(e,r,p,c,out,mutant);let work=0,slices=0,done=false;
  while(!done){let charged=0,actual=0;while(charged<budget){const next=it.next();if(next.done){done=true;break;}actual++;charged+=next.value;}assert.equal(actual,charged);assert.ok(actual<=budget);if(actual)slices++;work+=charged;}
  const edges=e.reduce((n,a)=>n+a.length,0);assert.ok(work<=6*N+3*edges);assert.equal(out.dead,c&~closure(e,r|p|(ALL&~c)));return {work,slices};
}
let cases=0,work=0,slices=0,max=0;
for(let enc=0;enc<512;enc++){const e=Array.from({length:N},(_,i)=>Array.from({length:N},(_,j)=>j).filter(j=>enc&bit(i*N+j)));for(let r=0;r<=ALL;r++)for(let p=0;p<=ALL;p++)for(let c=0;c<=ALL;c++)for(const b of [1,2,4]){const t=run(e,r,p,c,b);cases++;work+=t.work;slices+=t.slices;max=Math.max(max,t.work);}}
assert.throws(()=>run([[1],[0],[]],1,0,ALL,1,'free_scan'));
assert.equal(cases,786432);console.log(JSON.stringify({status:'HOST_MODEL_ONLY',cases,work,slices,max,unchargedEdgeRejected:true}));
