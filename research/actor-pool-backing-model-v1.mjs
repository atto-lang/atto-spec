// Host abstraction: two slots, logical admission versus retained backing.
import assert from 'node:assert/strict';
const capacity=2;
const initial=[{kind:'pool',open:true,live:0,retired:0,backing:2},{kind:'heap',open:true,live:0,retired:0,backing:0}];
const ops=['allocate','fail_allocate','retire','release','fail_release','destroy'];
function step(s,o,m=''){
  if(!s.open)return null;
  const occupied=s.live+s.retired;
  if(o==='allocate'&&occupied<capacity)return {...s,live:s.live+1,backing:s.backing+(s.kind==='heap'?1:0)};
  if(o==='fail_allocate'&&s.kind==='heap'&&occupied<capacity)return m==='failed_alloc_charge'?{...s,backing:s.backing+1}:s;
  if(o==='retire'&&s.live)return {...s,live:s.live-1,retired:s.retired+1,backing:s.backing-(m==='early_refund'?1:0)};
  if(o==='release'&&s.retired)return {...s,retired:s.retired-1,backing:s.backing-(s.kind==='heap'||m==='pool_refund'?1:0)};
  if(o==='fail_release'&&s.retired)return s;
  if(o==='destroy'&&(!occupied||m==='destroy_live'))return {...s,open:false,backing:0};
  return null;
}
function check(s,o,t){
  const occupied=s.live+s.retired;
  const eligible=s.open&&({allocate:occupied<capacity,fail_allocate:s.kind==='heap'&&occupied<capacity,retire:s.live>0,release:s.retired>0,fail_release:s.retired>0,destroy:occupied===0}[o]);
  assert.equal(t!==null,eligible);
  if(!t)return;
  assert.ok(t.live>=0&&t.retired>=0&&t.live+t.retired<=capacity);
  assert.equal(t.backing,t.open?(t.kind==='pool'?capacity:t.live+t.retired):0);
  if(!t.open)assert.equal(t.live+t.retired,0);
  if(o.startsWith('fail_'))assert.deepEqual(t,s);
}
const q=[...initial],seen=new Set(q.map(s=>JSON.stringify(s)));let decisions=0,accepted=0;
for(let i=0;i<q.length;i++)for(const o of ops){const s=q[i],t=step(s,o);check(s,o,t);decisions++;if(t){accepted++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push(t);}}}
const witnesses={};for(const m of ['failed_alloc_charge','early_refund','pool_refund','destroy_live']){let n=0;for(const s of q)for(const o of ops){try{check(s,o,step(s,o,m));}catch{n++;}}assert.ok(n,m);witnesses[m]=n;}
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,decisions,accepted,rejected:decisions-accepted,witnesses}));
