// Serialized host abstraction: one slot, self-cycle, weak upgrade, delayed retirement.
import assert from 'node:assert/strict';
const MAX=3;
const initial={g:0,v:0,lease:1,phase:'free',root:false,pin:false,edge:false,weak:0,charge:0,t:null};
const ops=['alloc','drop','pin','unpin','edge','weak','upgrade1','upgrade2','prepare','commit','receipt','fail_receipt','handoff'];
function step(s,op,m=''){
  const live=s.phase==='live',b=1<<(s.g-1),bump=s.v<MAX;
  switch(op){
    case 'alloc':return s.phase==='free'&&s.g<2?{...s,g:s.g+1,v:0,phase:'live',root:true,charge:1}:null;
    case 'drop':return live&&s.root&&bump?{...s,root:false,v:s.v+1}:null;
    case 'pin':return live&&s.root&&!s.pin&&bump?{...s,pin:true,v:s.v+1}:null;
    case 'unpin':return live&&s.pin&&bump?{...s,pin:false,v:s.v+1}:null;
    case 'edge':return live&&s.root&&bump?{...s,edge:!s.edge,v:s.v+1}:null;
    case 'weak':return live&&s.root?{...s,weak:s.weak|b}:null;
    case 'upgrade1':case 'upgrade2':{
      const g=Number(op.at(-1));
      return live&&!s.root&&(s.edge||m==='resurrect')&&(s.weak&(1<<(g-1)))&&(g===s.g||m==='stale_weak')&&bump?{...s,root:true,v:s.v+(m==='unversioned_upgrade'?0:1)}:null;}
    case 'prepare':return live&&!s.root&&!s.pin&&!s.t?{...s,t:{g:s.g,v:s.v,lease:s.lease}}:null;
    case 'commit':{
      if(!s.t)return null;
      if(!live||s.t.g!==s.g||s.t.v!==s.v||s.t.lease!==s.lease||!bump)return {...s,t:null};
      return {...s,t:null,phase:'retired',edge:false,v:s.v+1};}
    case 'receipt':return s.phase==='retired'?{...s,phase:'free',charge:0}:null;
    case 'fail_receipt':return s.phase==='retired'?s:null;
    case 'handoff':return s.lease<2?{...s,lease:s.lease+1}:null;
  }
}
function verify(s,op,t){
  if(!t)return;
  assert.equal(t.charge,t.phase==='free'?0:1);
  if(t.phase!=='live')assert.ok(!t.root&&!t.pin&&!t.edge);
  if(op.startsWith('upgrade')){assert.ok(s.phase==='live'&&!s.root&&s.edge);assert.equal(Number(op.at(-1)),s.g);assert.equal(t.v,s.v+1);}
  if(op==='commit'&&t.phase==='retired'&&s.phase==='live'){
    assert.ok(!s.root&&!s.pin);assert.equal(s.t.g,s.g);assert.equal(s.t.v,s.v);assert.equal(s.t.lease,s.lease);
  }
  if(op==='fail_receipt')assert.deepEqual(t,s);
}
const q=[initial],seen=new Set([JSON.stringify(initial)]);let decisions=0,accepted=0,upgrades=0,commits=0,rejectedTickets=0;
for(let i=0;i<q.length;i++)for(const op of ops){const s=q[i],t=step(s,op);verify(s,op,t);decisions++;if(t){accepted++;if(op.startsWith('upgrade'))upgrades++;if(op==='commit'){if(t.phase==='retired'&&s.phase==='live')commits++;else rejectedTickets++;}const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push(t);}}}
const witnesses={};for(const m of ['resurrect','stale_weak','unversioned_upgrade']){let n=0;for(const s of q)for(const op of ops){try{verify(s,op,step(s,op,m));}catch{n++;}}assert.ok(n,m);witnesses[m]=n;}
assert.ok(upgrades&&commits&&rejectedTickets);
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,decisions,accepted,upgrades,commits,rejectedTickets,witnesses}));
