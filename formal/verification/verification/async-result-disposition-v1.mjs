// HOST_ONLY: bounded two-operation lifecycle model, not a backend proof.
// Atomic transitions; models required operations, handle disposal, one successful
// owned value, physical retirement, fault delivery and normal shutdown.
// No fairness, weak memory, real channel transfer, or concrete Future ABI claims.
// Run: node verification/async-result-disposition-v1.mjs
function verify(mode,mutation=''){
 const active=x=>[1,2,3,6].includes(x);
 const initial={main:true,exited:false,flush:false,ops:[0,0],handles:[false,false],slots:[false,false],reports:0,drops:0,joined:[false,false]};
 const check=(v,m)=>{if(!v)throw Error(m)};
 const queue=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0;
 while(queue.length){
  const s=queue.pop();
  check(!s.exited||(!s.main&&s.flush&&!s.ops.some(active)),'exit with required work');
  check(s.reports===s.ops.filter(x=>x===3||x===5).length,'lost or duplicate fault');
  check(s.drops+s.slots.filter(Boolean).length===s.ops.filter(x=>x===2||x===4).length,'value lost or duplicated');
  check(mode==='value'||!s.slots.some(Boolean),'discard allocated value slot');
  check(s.joined.every((j,i)=>!j||[4,5,7].includes(s.ops[i])),'join before physical retirement');
  if(s.exited)continue;
  const add=(f,label)=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;
   if(label==='drop_handle')check(t.ops.every((x,i)=>x===s.ops[i]),'handle drop cancelled operation');
   const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);queue.push(t);}};
  if(s.main)add(t=>{t.main=false;});
  for(let i=0;i<2;i++){
   const x=s.ops[i];
   // Main or an already admitted operation may admit a descendant.
   if(x===0&&(s.main||s.ops.some(active)))add(t=>{t.ops[i]=1;t.handles[i]=mode==='value';});
   if(s.handles[i])add(t=>{t.handles[i]=false;if(t.slots[i]){t.slots[i]=false;t.drops++;}if(mutation==='drop_cancels'&&x===1)t.ops[i]=7;},'drop_handle');
   if(x===1){
    add(t=>{t.ops[i]=2;if(t.handles[i]||mutation==='allocate_discard')t.slots[i]=true;else if(mutation!=='skip_drop')t.drops++;});
    add(t=>{t.ops[i]=3;if(mutation!=='swallow_fault')t.reports++;});
    add(t=>{t.ops[i]=6;});
   }
   if([2,3,6].includes(x))add(t=>{t.ops[i]=x===2?4:x===3?5:7;});
   if(mode==='join'&&!s.joined[i]&&([4,5,7].includes(x)||(mutation==='early_join'&&x===1)))add(t=>{t.joined[i]=true;});
  }
  if(!s.main&&!s.ops.some(active)&&!s.flush)add(t=>{t.flush=true;});
  if(!s.main&&s.flush&&!s.ops.some(active))add(t=>{t.exited=true;});
  if(mutation==='early_exit'&&!s.main&&s.ops.some(active))add(t=>{t.flush=true;t.exited=true;});
 }
 return {mode,states:seen.size,edges};
}
function main(){
 const results=['discard','join','value'].map(m=>verify(m));
 const mutants=[['early_exit','discard'],['swallow_fault','discard'],['skip_drop','join'],['drop_cancels','value'],['allocate_discard','discard'],['early_join','join']];
 const rejected=mutants.map(([m,mode])=>{try{verify(mode,m);}catch(e){return {mutation:m,rejected:String(e)};}throw Error('mutation survived: '+m);});
 return {results,rejected};
}
console.log(JSON.stringify(main(),null,2));
