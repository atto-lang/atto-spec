// HOST_ONLY abstract zero-buffer rendezvous; two writes, two reads, three live leases.
// Atomic pairing, explicit cancellation, close, physical retirement, root sealing.
// No concrete scheduler, fairness, memory-order, payload destructor or source proof.
function verifyRendezvous(mutant=""){
 const initial={w:[0,0],r:[0,0],rv:[0,0],owner:[0,0],closed:false,sealed:false,exited:false,quota:0};
 // state: 0 unadmitted,1 pending,2 committed awaiting retirement,3 cancelled awaiting retirement,
 // 4 closed awaiting retirement,5 retired committed,6 retired cancelled,7 retired closed.
 // owner: 0 producer, 1 pending write descriptor, 2 delivered reader, 3 returned to producer.
 const active=x=>x>=1&&x<=4;
 const todo=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0;
 const req=(x,m)=>{if(!x)throw Error(m);};
 while(todo.length){
  const s=todo.pop();
  req(s.quota===s.w.filter(active).length+s.r.filter(active).length,"quota debt");
  req(!s.exited||(s.sealed&&s.quota===0),"exit with pending work");
  const values=s.rv.filter(Boolean);
  req(new Set(values).size===values.length,"duplicate committed write");
  for(let i=0;i<2;i++){
   req((s.r[i]===2||s.r[i]===5)===(s.rv[i]!==0),"reader outcome/payload mismatch");
   const phase=s.w[i];
   req(s.owner[i]===(phase===0?0:phase===1?1:phase===2||phase===5?2:3),"write ownership mismatch");
   req((phase===2||phase===5)===values.includes(i+1),"committed write not paired with reader");
  }
  if(s.exited)continue;
  const add=(f)=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
  if(!s.sealed)add(t=>{t.sealed=true;});
  if(!s.closed)add(t=>{t.closed=true;for(let i=0;i<2;i++){if(t.w[i]===1){t.w[i]=4;if(mutant!=="lose_close")t.owner[i]=3;}if(t.r[i]===1)t.r[i]=4;}});
  for(let i=0;i<2;i++){
   if(!s.sealed&&!s.closed&&s.quota<3){
    if(s.w[i]===0)add(t=>{t.w[i]=1;t.owner[i]=1;t.quota++;});
    if(s.r[i]===0)add(t=>{t.r[i]=1;t.quota++;});
   }
   if(s.w[i]===1)add(t=>{t.w[i]=3;t.owner[i]=3;});
   if(s.r[i]===1)add(t=>{t.r[i]=3;});
   for(let j=0;j<2;j++)if(s.w[i]===1&&s.r[j]===1&&!s.closed)add(t=>{t.w[i]=2;t.r[j]=2;t.owner[i]=2;t.rv[j]=i+1;if(mutant==="duplicate"&&t.r[1-j]===1){t.r[1-j]=2;t.rv[1-j]=i+1;}});
   if(mutant==="unpaired"&&s.w[i]===1)add(t=>{t.w[i]=2;t.owner[i]=2;});
   if(mutant==="rollback"&&s.w[i]===2)add(t=>{t.w[i]=3;t.owner[i]=3;});
   for(const k of ["w","r"])if(s[k][i]>=2&&s[k][i]<=4)add(t=>{t[k][i]+=3;if(mutant!=="leak")t.quota--;});
  }
  if(s.sealed&&(s.quota===0||mutant==="early_exit"))add(t=>{t.exited=true;});
 }
 return {states:seen.size,edges};
}
function run(){const baseline=verifyRendezvous();const rejected=["lose_close","duplicate","unpaired","rollback","leak","early_exit"].map(m=>{try{verifyRendezvous(m);}catch(e){return {mutation:m,reason:e.message};}throw Error("mutant survived "+m);});return {baseline,rejected};}
console.log(JSON.stringify(run(),null,2));
