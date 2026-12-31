// HOST_ONLY bounded safety model of two required-operation leases.
// Delivery claims outlive logical settlement and physical operation retirement.
// No concrete scheduler, fairness, weak-memory or arbitrary-size proof.
function verify(mutant=""){
 const initial={phase:[0,0],claimed:[0,0],delivery:[0,0],faults:0,expected:0,sealed:false,cancelled:false};
 const todo=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0;
 const req=(b,m)=>{if(!b)throw Error(m)};
 while(todo.length){
  const s=todo.pop();
  req(s.faults===s.expected,"lost delivery failure");
  const drained=s.sealed&&s.phase.every(p=>p===0||p===3)&&(mutant==="ignore_delivery"||s.delivery.every(d=>d!==1));
  req(!drained||!s.delivery.includes(1),"drain while notification in flight");
  for(let i=0;i<2;i++){
   req(s.claimed[i]<=1,"duplicate cancellation claim");
   req(s.delivery[i]===0||s.claimed[i]===1,"delivery without claim");
   req(s.claimed[i]===0||s.cancelled,"claim without cancellation");
  }
  const add=f=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
  if(!s.sealed)add(t=>{t.sealed=true;});
  if(!s.cancelled&&(!s.sealed||s.phase.some(p=>p===1||p===2)))add(t=>{t.sealed=true;t.cancelled=true;});
  for(let i=0;i<2;i++){
   if(s.phase[i]===0&&(!s.sealed||(!s.cancelled&&s.phase.includes(1))))add(t=>{t.phase[i]=1;});
   if(s.phase[i]===1){
    add(t=>{t.phase[i]=2;});add(t=>{t.phase[i]=2;t.faults++;t.expected++;});
   }
   if(s.phase[i]===2)add(t=>{t.phase[i]=3;});
   if(s.cancelled&&(s.phase[i]===1||(mutant==="late_claim"&&s.phase[i]===3))&&(!s.claimed[i]||mutant==="duplicate")){
    add(t=>{req(t.phase[i]===1,"claim on retired operation");t.claimed[i]++;t.delivery[i]=1;});
   }
   if(s.delivery[i]===1){
    add(t=>{t.delivery[i]=2;});
    add(t=>{t.delivery[i]=2;t.expected++;if(mutant!=="lost_fault")t.faults++;});
   }
  }
 }
 return {states:seen.size,edges};
}
function run(){const baseline=verify();const rejected=["ignore_delivery","late_claim","duplicate","lost_fault"].map(m=>{try{verify(m)}catch(e){return {mutation:m,reason:e.message}}throw Error("mutant survived "+m)});return {baseline,rejected};}
console.log(JSON.stringify(run(),null,2));
