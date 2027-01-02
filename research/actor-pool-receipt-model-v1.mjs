// Host-only bounded model: two lifetimes, two independent pin receipts, delayed release.
import assert from 'node:assert/strict';
const initial={generation:0,phase:'free',root:false,issued:0,pins:0,charge:0};
const ops=[{kind:'allocate'},{kind:'drop'},{kind:'pin'},{kind:'retire'}];
for(let g=1;g<=2;g++){
  for(let id=1;id<=2;id++)ops.push({kind:'unpin',g,id});
  for(const success of [false,true])ops.push({kind:'receipt',g,success});
}
function step(s,o,m=''){
  switch(o.kind){
    case 'allocate':
      if(s.phase!=='free'||s.generation===2)return null;
      return {...s,generation:s.generation+1,phase:'live',root:true,issued:0,pins:0,charge:1};
    case 'drop': return s.phase==='live'&&s.root?{...s,root:false}:null;
    case 'pin':
      if(s.phase!=='live'||!s.root||s.issued===2)return null;
      return {...s,issued:s.issued+1,pins:s.pins|(1<<s.issued)};
    case 'unpin':{
      const b=1<<(o.id-1);
      if(s.phase!=='live'||(m!=='stale_pin'&&o.g!==s.generation)||!(s.pins&b))return null;
      return {...s,pins:m==='collapse_pins'?0:s.pins&~b};
    }
    case 'retire':
      if(s.phase!=='live'||s.root||s.pins)return null;
      return {...s,phase:'retired',charge:m==='early_refund'?0:s.charge};
    case 'receipt':
      if(s.phase!=='retired'||(m!=='stale_receipt'&&o.g!==s.generation)||(!o.success&&m!=='failed_receipt'))return null;
      return {...s,phase:'free',charge:0};
  }
}
function check(s,o,t){
  // Separate decision oracle. Reject is represented by no transition.
  let expected=false;
  if(o.kind==='allocate')expected=s.phase==='free'&&s.generation<2;
  if(o.kind==='drop')expected=s.phase==='live'&&s.root;
  if(o.kind==='pin')expected=s.phase==='live'&&s.root&&s.issued<2;
  if(o.kind==='unpin')expected=s.phase==='live'&&o.g===s.generation&&Boolean(s.pins&(1<<(o.id-1)));
  if(o.kind==='retire')expected=s.phase==='live'&&!s.root&&s.pins===0;
  if(o.kind==='receipt')expected=s.phase==='retired'&&o.g===s.generation&&o.success;
  assert.equal(t!==null,expected);
  if(!t)return;
  assert.equal(t.charge,t.phase==='free'?0:1);
  assert.equal(t.pins&~((1<<t.issued)-1),0);
  if(t.phase!=='live'){assert.equal(t.root,false);assert.equal(t.pins,0);}
  if(o.kind==='unpin')assert.equal(t.pins,s.pins&~(1<<(o.id-1)));
  if(o.kind==='allocate')assert.equal(t.generation,s.generation+1);
  else assert.equal(t.generation,s.generation);
}
const q=[initial],seen=new Set([JSON.stringify(initial)]);let decisions=0,accepted=0;
for(let i=0;i<q.length;i++)for(const o of ops){
  const s=q[i],t=step(s,o);check(s,o,t);decisions++;
  if(t){accepted++;const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push(t);}}
}
const witnesses={};
for(const m of ['stale_pin','collapse_pins','early_refund','stale_receipt','failed_receipt']){
  let n=0;for(const s of q)for(const o of ops){try{check(s,o,step(s,o,m));}catch{n++;}}
  assert.ok(n>0,m);witnesses[m]=n;
}
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,decisions,accepted,rejected:decisions-accepted,witnesses}));
