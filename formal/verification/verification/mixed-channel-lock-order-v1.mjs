// HOST_ONLY abstract interleaving model: two opposing transfers, another pair,
// and a three-channel combination. Locks acquired one at a time in identity
// order. Proves bounded deadlock freedom and publication-after-unlock; no
// claim of weak-memory ordering, arbitrary code, fairness or guest execution.
function verifyLockOrder(mutant=""){
  // Abstract three lock identities and four concurrent operations.
  // Each operation acquires one lock at a time, commits, releases, publishes.
  const order=[[0,1],[0,1],[1,2],[0,1,2]];
  if(mutant==="reverse_pair")order[1]=[1,0];
  if(mutant==="reverse_combination")order[3]=[2,1,0];
  const initial={pc:[0,0,0,0],owner:[-1,-1,-1],commits:[0,0,0,0],publications:[0,0,0,0]};
  const todo=[initial],seen=new Set([JSON.stringify(initial)]);
  let edges=0,terminal=0;
  const req=(b,m)=>{if(!b)throw Error(m)};
  while(todo.length){
    const s=todo.pop();let enabled=0;
    const add=(f)=>{const t=JSON.parse(JSON.stringify(s));f(t);enabled++;edges++;const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);todo.push(t);}};
    for(let i=0;i<order.length;i++){
      const locks=order[i],n=locks.length,p=s.pc[i];
      req(s.commits[i]<=1&&s.publications[i]<=s.commits[i],"duplicate or precommit publication");
      for(let l=0;l<3;l++){
        const held=p<=n+1&&locks.slice(0,Math.min(p,n)).includes(l);
        req((s.owner[l]===i)===held,"lock accounting mismatch");
      }
      if(s.publications[i])req(!s.owner.includes(i),"callback under channel lock");
      if(p<n&&s.owner[locks[p]]===-1)add(t=>{t.owner[locks[p]]=i;t.pc[i]++;});
      if(p===n)add(t=>{t.commits[i]++;t.pc[i]++;if(mutant==="publish_locked")t.publications[i]++;});
      if(p===n+1)add(t=>{for(const l of locks)t.owner[l]=-1;t.pc[i]++;});
      if(p===n+2)add(t=>{t.publications[i]++;t.pc[i]++;});
    }
    if(s.pc.every((p,i)=>p===order[i].length+3)){terminal++;continue;}
    req(enabled>0,"reachable lock deadlock");
  }
  return {states:seen.size,edges,terminal};
}
function run(){const baseline=verifyLockOrder();const rejected=["reverse_pair","reverse_combination","publish_locked"].map(m=>{try{verifyLockOrder(m);}catch(e){return {mutation:m,reason:e.message};}throw Error("mutant survived "+m);});return {baseline,rejected};}
console.log(JSON.stringify(run(),null,2));
