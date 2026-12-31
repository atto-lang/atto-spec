// Finite parent protocol model: two accepted messages, two incarnations, no fairness.
// Complements the directed FIFO product; not compiler implementation refinement.
// Run: node models/dual-fence-v1.mjs
function verifyDualFence(){
 // Bounded reference model, no actual runtime refinement claim.
 const events=[["ready",1],["ready",2],["start"],["dispatch"],["resume"],["close"],["done",1,0],["done",1,1],["done",1,2],["done",2,2],["cancel"],["fault"]];
 for(const g of [1,2])for(const seq of [-1,0,1,2])events.push(["reply",g,seq]);
 const initial={phase:"starting",processed:0,observed:0,pending:-1,terminal:null};
 const terminal=s=>["failed","cancelled","completed"].includes(s.phase);
 function transition(s,e,mutation){
  const [op,g,n]=e,t={...s};
  const fail=code=>({...t,phase:"failed",pending:-1,terminal:code});
  if(terminal(s)){
   if(mutation==="resurrect"&&op==="resume"&&s.phase==="cancelled")return {...t,phase:"draining",terminal:null};
   return t;
  }
  if(op==="cancel")return {...t,phase:"cancelled",pending:-1,terminal:"cancel"};
  if(op==="fault")return fail("fault");
  if(op==="ready")return (g===1&&s.phase==="starting")?{...t,phase:"ready"}:fail("ready");
  if(op==="start")return s.phase==="ready"?{...t,phase:"draining"}:t;
  if(op==="dispatch")return s.phase==="draining"&&s.pending===-1&&s.processed===s.observed&&s.processed<2?{...t,pending:s.processed}:t;
  if(op==="reply"){
   if(s.phase!=="draining"||s.pending<0||(mutation!=="ignoreIncarnation"&&g!==1)||(mutation!=="ignoreSequence"&&n!==s.pending))return fail("reply");
   return {...t,pending:-1,processed:s.processed+1};
  }
  if(op==="resume")return s.phase==="draining"&&s.observed<s.processed?{...t,observed:s.observed+1}:t;
  if(op==="close")return s.phase==="draining"&&s.observed===2&&s.processed===2&&s.pending===-1?{...t,phase:"closing"}:t;
  if(op==="done")return s.phase==="closing"&&g===1&&(mutation==="ignoreDoneCount"||n===s.processed)?{...t,phase:"completed",terminal:"done"}:fail("done");
  throw Error("event");
 }
 function violations(s,e,t){
  const [op,g,n]=e, out=[];
  if(terminal(s)&&JSON.stringify(t)!==JSON.stringify(s))out.push("terminal immutability");
  if(t.processed!==s.processed&&!(op==="reply"&&s.phase==="draining"&&s.pending===s.processed&&s.pending>=0&&g===1&&n===s.pending&&t.processed===s.processed+1))out.push("exact receipt identity");
  if(t.observed!==s.observed&&!(op==="resume"&&!terminal(s)&&s.phase==="draining"&&s.observed<s.processed&&t.observed===s.observed+1))out.push("observer fence");
  if(t.phase==="completed"&&!terminal(s)&&!(op==="done"&&s.phase==="closing"&&g===1&&n===2&&s.processed===2&&s.observed===2))out.push("terminal completion authority");
  if(!(0<=t.observed&&t.observed<=t.processed&&t.processed<=2&&(t.pending===-1||t.pending===t.processed)))out.push("bounded queue");
  return out;
 }
 function explore(mutation){
  const key=s=>JSON.stringify(s), seen=new Map([[key(initial),{state:initial,trace:[]}]]), todo=[key(initial)];let edges=0,first=null,bad=0;
  for(let i=0;i<todo.length;i++){
   const {state:s,trace}=seen.get(todo[i]);
   for(const e of events){
    const t=transition(s,e,mutation);edges++;const v=violations(s,e,t);
    if(v.length){bad++;if(!first)first={trace:[...trace,e],violations:v};}
    const k=key(t);if(!seen.has(k)){seen.set(k,{state:t,trace:[...trace,e]});todo.push(k);}
   }
  }
  return {states:seen.size,edges,bad,first};
 }
 const good=explore("correct"), mutants=Object.fromEntries(["ignoreIncarnation","ignoreSequence","resurrect","ignoreDoneCount"].map(m=>[m,explore(m)]));
 if(good.bad||Object.values(mutants).some(m=>!m.bad))throw Error("failed model safety or mutation control");
 return {good,mutants};
}
console.log(JSON.stringify(verifyDualFence()));
