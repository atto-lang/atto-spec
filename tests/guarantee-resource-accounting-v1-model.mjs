import assert from 'node:assert/strict';
// Finite abstract model: atomic transitions, two reservation identities,
// independent count/byte limits. No implementation or concurrency proof.
const limits=[2,3], charges=[[1,0],[1,3]];
function explore(mutant='none') {
 const queue=[[0,0,0,0]], seen=new Set(); let edges=0;
 while(queue.length){
  const s=queue.pop(), key=s.join(','); if(seen.has(key))continue; seen.add(key);
  const [a,b,c,d]=s, flags=[a,b];
  assert.equal(c,a*charges[0][0]+b*charges[1][0]);
  assert.equal(d,a*charges[0][1]+b*charges[1][1]);
  assert(c>=0&&c<=limits[0]&&d>=0&&d<=limits[1]);
  for(let i=0;i<2;i++){
   const [x,y]=charges[i];
   for(const reserve of [true,false]){
    const t=s.slice();
    if(reserve && !flags[i] && x<=limits[0]-c && y<=limits[1]-d){t[i]=1;t[2]+=x;t[3]+=y;}
    else if(!reserve && (flags[i]||mutant==='duplicate-refund')){t[i]=0;t[2]-=x;t[3]-=y;}
    else if(reserve && mutant==='partial-charge' && flags[i]){t[2]+=x;}
    edges++;queue.push(t);
   }
  }
 }
 return {states:seen.size,edges};
}
console.log(explore());
for(const m of ['duplicate-refund','partial-charge'])assert.throws(()=>explore(m),assert.AssertionError);
console.log('2 mutation controls rejected');
