// Independent two-slot, two-generation finite ticket model.
// Stale events are ignored in this abstract contract; not a claim about the browser's fail-closed error policy.
// Two sequential messages per generation. No fairness, persistence, or runtime refinement proof.
// Run: node models/pooled-ticket-fence-v1.mjs
function pooledFenceAudit(){
 const events=[];
 for(let slot=0;slot<2;slot++){
  for(const op of ["spawn","dispatch","cancel","close"])events.push({slot,op});
  for(let gen=1;gen<=2;gen++)for(let seq=0;seq<2;seq++)events.push({slot,op:"ack",gen,seq});
 }
 const initial=Array.from({length:2},()=>({gen:0,phase:"idle",next:0,pending:false}));
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function step(state,e,mutant){
  const route=mutant==="wrongSlot"&&e.op==="ack"?1-e.slot:e.slot;
  const x=state[route],t={...x};
  if(e.op==="spawn"&&["idle","done","cancelled"].includes(x.phase)&&x.gen<2)Object.assign(t,{gen:x.gen+1,phase:"active",next:0,pending:false});
  if(e.op==="dispatch"&&x.phase==="active"&&!x.pending&&x.next<2)t.pending=true;
  if(e.op==="cancel"&&x.phase==="active")Object.assign(t,{phase:"cancelled",pending:false});
  if(e.op==="close"&&x.phase==="active"&&!x.pending&&x.next===2)t.phase="done";
  if(e.op==="ack"&&x.phase==="active"&&(x.pending||mutant==="ignorePending")&&x.next<2&&(e.gen===x.gen||mutant==="ignoreGeneration")&&(e.seq===x.next||mutant==="ignoreSequence"))Object.assign(t,{next:x.next+1,pending:false});
  return state.map((a,i)=>i===route?t:a);
 }
 function expected(state,e){
  // Abstract authorization via the single outstanding ticket in the addressed slot.
  const x=state[e.slot];let want={...x};
  switch(e.op){
   case "spawn": if(x.phase!=="active"&&x.gen!==2)want={gen:x.gen+1,phase:"active",next:0,pending:false};break;
   case "dispatch": if(x.phase==="active"&&x.next!==2)want.pending=true;break;
   case "cancel": if(x.phase==="active"){want.phase="cancelled";want.pending=false;}break;
   case "close": if(x.phase==="active"&&x.next===2)want.phase="done";break;
   case "ack":{
    const ticket=x.phase==="active"&&x.pending?[e.slot,x.gen,x.next]:null;
    if(ticket&&same(ticket,[e.slot,e.gen,e.seq])){want.next++;want.pending=false;}break;
   }
  }
  return state.map((a,i)=>i===e.slot?want:a);
 }
 function explore(mutant){
  const queue=[initial],seen=new Set([JSON.stringify(initial)]),parent=new Map(),keys=[JSON.stringify(initial)];let edges=0,bad=0,first=null,reuse=0,stale=0;
  for(let i=0;i<queue.length;i++)for(const e of events){
   const s=queue[i],t=step(s,e,mutant);edges++;
   if(e.op==="spawn"&&s[e.slot].gen===1&&t[e.slot].gen===2)reuse++;
   if(e.op==="ack"&&s[e.slot].phase==="active"&&s[e.slot].gen===2&&e.gen===1)stale++;
   if(!same(t,expected(s,e))){bad++;if(!first){const trace=[e];let k=keys[i];while(parent.has(k)){const p=parent.get(k);trace.push(p.event);k=p.from;}first=trace.reverse();}}
   const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);queue.push(t);keys.push(k);parent.set(k,{from:keys[i],event:e});}
  }
  return {states:seen.size,edges,bad,reuse,stale,first};
 }
 const correct=explore("correct"),mutants=Object.fromEntries(["wrongSlot","ignoreGeneration","ignoreSequence","ignorePending"].map(m=>[m,explore(m)]));
 if(correct.bad||Object.values(mutants).some(m=>!m.bad)||!correct.reuse||!correct.stale)throw Error("model or negative control failed");
 return {correct,mutants};
}
console.log(JSON.stringify(pooledFenceAudit()));
