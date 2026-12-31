import assert from 'node:assert/strict';
// Abstract two-node durable writer model. Epoch authority and storage fence
// are atomic here; implementation must establish that refinement separately.
function explore(mutant) {
 const initial={epoch:0,owner:0,lease:[0,-1],fence:0,partition:false};
 const queue=[initial], seen=new Set();
 for(let i=0;i<queue.length;i++) {
  const s=queue[i], key=JSON.stringify(s); if(seen.has(key))continue; seen.add(key);
  const writers=s.lease.map((e,n)=>e>=0&&(mutant||e===s.fence)?n:-1).filter(n=>n>=0);
  if(writers.length>1 || writers.some(n=>n!==s.owner))return {states:seen.size,violation:true,witness:s};
  const next=[{...s,partition:!s.partition}];
  if(s.epoch<3){const owner=1-s.owner,epoch=s.epoch+1,lease=[...s.lease];lease[owner]=epoch;next.push({...s,owner,epoch,lease,fence:epoch});}
  if(!s.partition){const lease=[...s.lease];lease[1-s.owner]=-1;next.push({...s,lease});}
  for(const n of next)if(!seen.has(JSON.stringify(n)))queue.push(n);
 }
 return {states:seen.size,violation:false};
}
const safe=explore(false),mutant=explore(true);assert.equal(safe.violation,false);assert.equal(mutant.violation,true);console.log(JSON.stringify({safe,mutant}));
