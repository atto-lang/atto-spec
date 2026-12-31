import assert from 'node:assert/strict';
// Two concurrent deployments, capacity two; each reserves two units.
function explore(mutant) {
 const queue=[[0,0]], seen=new Set(); // 0 idle, 1 checked, 2 reserved, 3 active
 for(let i=0;i<queue.length;i++) {
  const s=queue[i], key=s.join(','); if(seen.has(key))continue; seen.add(key);
  const used=s.filter(x=>x>=2).length*2;
  if(used>2)return {states:seen.size,violation:true,witness:s};
  for(let j=0;j<2;j++) {
   const n=[...s];
   if(s[j]===0 && used===0)n[j]=1;
   else if(s[j]===1 && (mutant||used===0))n[j]=2;
   else if(s[j]===2)n[j]=3;
   else if(s[j]!==0)n[j]=0;
   else continue;
   if(!seen.has(n.join(',')))queue.push(n);
  }
 }
 return {states:seen.size,violation:false};
}
const safe=explore(false),mutant=explore(true);assert.equal(safe.violation,false);assert.equal(mutant.violation,true);console.log(JSON.stringify({safe,mutant}));
