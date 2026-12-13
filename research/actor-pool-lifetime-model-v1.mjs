// Finite host abstraction: one authority, one backing address, two lifetimes.
import assert from 'node:assert/strict';
const init = { epoch: 0, open: false, live: false, generation: 0 };
const MAX = 2;
const ops = [{ kind: 'create' }, { kind: 'destroy' }, { kind: 'alloc' }];
for (let epoch=1; epoch<=MAX; epoch++) for (let generation=1; generation<=MAX; generation++)
  for (const kind of ['read', 'release']) ops.push({kind,epoch,generation});
function step(s,o,mutant='') {
  if (o.kind==='create') return !s.open && (s.epoch<MAX || mutant==='wrap') ? {...s,open:true,epoch:s.epoch===MAX?1:s.epoch+1,generation:0} : null;
  if (o.kind==='destroy') return s.open && !s.live ? {...s,open:false} : null;
  if (o.kind==='alloc') return s.open && !s.live && s.generation<MAX ? {...s,live:true,generation:s.generation+1} : null;
  if (!s.open || !s.live || (mutant!=='omit_epoch' && o.epoch!==s.epoch) || (mutant!=='omit_generation' && o.generation!==s.generation)) return null;
  return o.kind==='release' ? {...s,live:false} : s;
}
function check(s,o,t) {
  const eligible = o.kind==='create' ? !s.open && s.epoch<MAX : o.kind==='destroy' ? s.open && !s.live : o.kind==='alloc' ? s.open && !s.live && s.generation<MAX : s.open && s.live && o.epoch===s.epoch && o.generation===s.generation;
  assert.equal(t!==null,eligible);
  if (!t) return;
  assert.ok(!t.live || t.open);
  if(o.kind==='create') assert.deepEqual(t,{epoch:s.epoch+1,open:true,live:false,generation:0});
  else if(o.kind==='alloc') assert.deepEqual(t,{...s,live:true,generation:s.generation+1});
  else if(o.kind==='destroy') assert.deepEqual(t,{...s,open:false});
  else if(o.kind==='release') assert.deepEqual(t,{...s,live:false});
  else assert.deepEqual(t,s);
}
const q=[init],seen=new Set([JSON.stringify(init)]);let decisions=0,accepted=0;
for(let k=0;k<q.length;k++)for(const o of ops){const s=q[k],t=step(s,o);check(s,o,t);decisions++;if(t){accepted++;const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push(t);}}}
const witnesses={};
for(const m of ['omit_epoch','omit_generation','wrap']){let n=0;for(const s of q)for(const o of ops){try{check(s,o,step(s,o,m));}catch{n++;}}assert.ok(n);witnesses[m]=n;}
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,decisions,accepted,witnesses}));
