// Bounded host protocol model. One serial DATA slot, two incarnations,
// two invocations per incarnation and two suspensions per invocation.
// Trusted physical return and cleanup receipts. No scheduler fairness assumption.
import assert from 'node:assert/strict';
const start={epoch:1,id:0,wait:0,phase:'free',early:false,cancel:false};
const waiting=p=>p==='parking'||p==='parked';
function step(s,op,epoch,id,wait) {
  const p=s.phase, change=patch=>({...s,...patch});
  if(op==='admit') return p==='free'&&s.id<2 ?
    {...start,epoch:s.epoch,id:s.id+1,phase:'running'} : s;
  if(op==='restore') return p==='free'&&s.epoch<2 ? {...start,epoch:s.epoch+1} : s;
  if(epoch!==s.epoch||id!==s.id||p==='free'||p==='quarantine') return s;
  if(op==='cancel') {
    if(s.cancel || p==='cleanup') return s;
    return change({cancel:true,phase:p==='parked'?'cleanup':p});
  }
  if(wait!==s.wait) return s;
  if(op==='prepare'&&p==='running'&&!s.cancel&&s.wait<2)
    return change({wait:s.wait+1,phase:'parking',early:false});
  if(op==='wake'&&!s.cancel&&waiting(p)&&!s.early)
    return p==='parking'?change({early:true}):change({phase:'running'});
  if(op==='returned'&&p==='parking')
    return change({phase:s.cancel?'cleanup':s.early?'running':'parked',early:false});
  if(op==='finish'&&p==='running') return change({phase:'cleanup'});
  if(op==='uncertain'&&p==='cleanup') return change({phase:'quarantine'});
  if(op==='retire'&&p==='cleanup') return {...start,epoch:s.epoch,id:s.id};
  return s;
}
function verify(s,op,e,i,w,n) {
  const live=s.phase!=='free', current=e===s.epoch&&i===s.id;
  if(live && (op==='admit'||op==='restore')) assert.equal(n,s);
  if(s.phase==='quarantine') assert.equal(n,s);
  if(!['admit','restore'].includes(op)&&(!current||(op!=='cancel'&&w!==s.wait))) assert.equal(n,s);
  if(live&&n.phase==='free') assert.ok(op==='retire'&&s.phase==='cleanup'&&current&&s.wait===w);
  if(op==='wake'){
    const valid=current&&w===s.wait&&!s.cancel&&!s.early&&waiting(s.phase);
    if(!valid) assert.equal(n,s);
    else if(s.phase==='parking') assert.deepEqual(n,{...s,early:true});
    else assert.deepEqual(n,{...s,phase:'running'});
  }
  if(s.phase==='parking'&&op!=='returned') assert.equal(n.phase,'parking');
  if(s.phase==='parking'&&op==='returned'&&current&&w===s.wait)
    assert.equal(n.phase,s.cancel?'cleanup':s.early?'running':'parked');
  if(n.early) assert.equal(n.phase,'parking');
  if(n.cancel) assert.notEqual(n.phase,'parked');
}
const seen=new Set(), todo=[start];
let edges=0;
while(todo.length){
  const s=todo.pop(),key=JSON.stringify(s);
  if(seen.has(key)) continue;
  seen.add(key);
  for(const op of ['admit','restore','prepare','wake','cancel','returned','finish','retire','uncertain'])
    for(let e=0;e<=3;e++) for(let i=0;i<=3;i++) for(let w=0;w<=3;w++){
      const n=step(s,op,e,i,w);
      verify(s,op,e,i,w,n);
      if(n!==s) todo.push(n);
      edges++;
    }
}
const a=step(start,'admit'), p=step(a,'prepare',1,1,0);
const latch=step(p,'wake',1,1,1), resumed=step(latch,'returned',1,1,1);
const p2=step(resumed,'prepare',1,1,1), parked=step(p2,'returned',1,1,2);
assert.equal(parked.phase,'parked');
assert.equal(step(parked,'wake',1,1,1),parked);
assert.equal(step(parked,'wake',1,1,2).phase,'running');
const cancelled=step(latch,'cancel',1,1,1);
const cleanup=step(cancelled,'returned',1,1,1);
const q=step(cleanup,'uncertain',1,1,1);
assert.equal(q.phase,'quarantine');
assert.equal(step(cleanup,'retire',1,1,1).phase,'free');
// Unsafe successors must be caught by the transition checks.
for(const [s,op,w,n] of [[parked,'wake',1,resumed],[p,'wake',1,resumed],
  [cancelled,'returned',1,resumed],[q,'retire',1,start],[latch,'wake',1,p]])
  assert.throws(()=>verify(s,op,1,1,w,n),assert.AssertionError);
console.log({states:seen.size,edges,negativeControls:5});
