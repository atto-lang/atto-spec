// HOST_ONLY abstract two-lease cancellation and drain model. Separates late
// hook registration, callback dispatch, logical settlement, physical retirement,
// fault accounting and root sealing. Bounded safety only; no native/guest proof.
function verify(mutant=""){
 // 2 leases; phases 0 not admitted, 1 live, 2 settled, 3 retired.
 // Hook 0 absent, 1 registered, 2 executing, 3 finished.
 const init={sealed:false,cancelled:false,drained:false,phase:[0,0],hook:[0,0],invoked:[0,0],faults:0,receipt:-1,dispatch:false};
 const todo=[init],seen=new Set([JSON.stringify(init)]);let edges=0;
 const req=(v,m)=>{if(!v)throw Error(m)};
 while(todo.length){
  const s=todo.pop();
  req(!s.drained||(s.sealed&&s.phase.every(x=>x===0||x===3)&&!s.dispatch&&!s.hook.includes(2)),"premature drainage");
  req(!s.drained||s.receipt===s.faults,"stale failure receipt");
  req(s.invoked.every(x=>x<=1),"duplicate cancellation callback");
  const add=f=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
  if(s.drained)continue;
  if(!s.sealed)add(t=>{t.sealed=true;});
  if(!s.cancelled)add(t=>{t.sealed=true;t.cancelled=true;t.dispatch=true;});
  for(let i=0;i<2;i++){
   const p=s.phase[i],h=s.hook[i];
   if(p===0&&(!s.sealed||(s.phase.some(x=>x===1)&&(!s.cancelled||mutant==="admit_after_cancel"))))add(t=>{if(t.cancelled)req(false,"admission after cancellation");t.phase[i]=1;});
   if(p===1&&h===0)add(t=>{t.hook[i]=1;});
   if(s.cancelled&&p===1&&h===1)add(t=>{t.hook[i]=2;t.invoked[i]++;});
   if(h===2){
    add(t=>{t.hook[i]=3;});
    add(t=>{t.hook[i]=3;t.faults++;});
    if(mutant==="double_callback")add(t=>{t.invoked[i]++;});
   }
   if(p===1)add(t=>{t.phase[i]=2;if(h===1)t.hook[i]=3;});
   if(p===2)add(t=>{t.phase[i]=3;});
   if(mutant==="forced_retire"&&s.cancelled&&p===1)add(t=>{t.phase[i]=3;req(false,"forced retirement before settlement");});
  }
  if(s.dispatch&&!s.phase.some((p,i)=>p===1&&s.hook[i]===1)&&!s.hook.includes(2))add(t=>{t.dispatch=false;});
  if(s.sealed&&s.phase.every(x=>x===0||x===3)&&!s.dispatch&&(!s.hook.includes(2)||mutant==="late_hook"))add(t=>{t.drained=true;t.receipt=t.faults;});
 }
 return {states:seen.size,edges};
}
function run(){const baseline=verify();const negative=["admit_after_cancel","double_callback","forced_retire","late_hook"].map(m=>{try{verify(m)}catch(e){return {mutation:m,reason:e.message}}throw Error("mutation survived "+m)});return {baseline,negative};}
console.log(JSON.stringify(run(),null,2));
