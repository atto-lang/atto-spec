// Independent finite supervisor model: two actors, two supervisor IDs, one ordinary message.
// Journal conservation, first terminal event, watch sealing and CONTROL priority.
// Mutant exploration stops at a violation; not an implementation or fairness proof.
// Run: node models/supervisor-control-priority-v1.mjs
function controlAudit(){
 const events=[];for(let slot=0;slot<2;slot++){for(let parent=1;parent<=2;parent++)events.push({op:"watch",slot,parent});events.push({op:"seal",slot});for(const outcome of ["done","failed","cancelled"])events.push({op:"terminal",slot,outcome});}events.push({op:"take"},{op:"message"});
 const initial={slots:[{watch:0,sealed:false,terminal:null},{watch:0,sealed:false,terminal:null}],queue:[],delivered:[],messages:1};
 function step(s,e,mutant){
  const t=JSON.parse(JSON.stringify(s)), x=t.slots[e.slot];let output=null;
  if(e.op==="watch"&&!x.terminal&&(!x.sealed||mutant==="ignoreSeal")&&(!x.watch||mutant==="reassign"))x.watch=e.parent;
  if(e.op==="seal")x.sealed=true;
  if(e.op==="terminal"&&(!x.terminal||mutant==="duplicateTerminal")){
   const notice={slot:e.slot,parent:x.watch,outcome:e.outcome};
   x.terminal=notice;t.queue.push(notice);
   if(t.queue.length>3)return null; // finite mutant exploration; first counterexample occurs before bound
  }
  if(e.op==="take"||e.op==="message"){
   if(t.queue.length&&(mutant!=="messageFirst"||!t.messages||e.op==="take")){
    output=t.queue.shift();t.delivered.push(output);
    if(t.delivered.length>3)return null;
   }else if(e.op==="message"&&t.messages){t.messages--;output="message";}
  }
  return {state:t,output};
 }
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function check(s,e,r){
  const t=r.state;
  if(e.op==="watch"){const x=s.slots[e.slot];if((x.terminal||x.sealed||x.watch)&&!eq(x,t.slots[e.slot]))return "watch authority";}
  for(let i=0;i<2;i++){
   if(s.slots[i].terminal&&!eq(s.slots[i].terminal,t.slots[i].terminal))return "immutable journal";
   const all=[...t.queue,...t.delivered].filter(n=>n.slot===i);
   if(all.length!==(t.slots[i].terminal?1:0)||all.some(n=>!eq(n,t.slots[i].terminal)))return "exactly once conservation";
  }
  if((e.op==="take"||e.op==="message")&&s.queue.length&&!eq(r.output,s.queue[0]))return "CONTROL FIFO priority";
  if(e.op==="terminal"&&!s.slots[e.slot].terminal){const n=t.slots[e.slot].terminal;if(!n||n.parent!==s.slots[e.slot].watch||n.outcome!==e.outcome)return "terminal binding";}
  return null;
 }
 function explore(mutant){
  const todo=[{s:initial,trace:[]}],seen=new Set([JSON.stringify(initial)]);let edges=0,bad=0,first=null;
  for(let i=0;i<todo.length;i++)for(const e of events){
   const {s,trace}=todo[i],r=step(s,e,mutant);if(!r)continue;edges++;
   const v=check(s,e,r);if(v){bad++;if(!first)first={trace:[...trace,e],violation:v};continue;}
   const k=JSON.stringify(r.state);if(!seen.has(k)){seen.add(k);todo.push({s:r.state,trace:[...trace,e]});}
  }
  return {states:seen.size,edges,bad,first};
 }
 const correct=explore("correct"),mutants=Object.fromEntries(["ignoreSeal","reassign","duplicateTerminal","messageFirst"].map(m=>[m,explore(m)]));if(correct.bad||Object.values(mutants).some(x=>!x.bad))throw Error("verification failed");
 return {correct,mutants};
}
console.log(JSON.stringify(controlAudit()));
