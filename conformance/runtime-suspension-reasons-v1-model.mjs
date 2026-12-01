// Bounded abstract oracle only, not production scheduler verification.
// Run: node conformance/runtime-suspension-reasons-v1-model.mjs
function check(){
 const events=["ready","cancel","fail","stale","wrong_domain","resume","retire","reclaim"];
 const initial={winner:null,dispatched:false,retired:false,reclaimed:false};
 function step(s,e){
  if(s.reclaimed)return s;
  if(["ready","cancel","fail"].includes(e)&&s.winner===null)return {...s,winner:e};
  if(e==="resume"&&s.winner!==null&&!s.dispatched)return {...s,dispatched:true};
  if(e==="retire"&&s.winner!==null)return {...s,retired:true};
  if(e==="reclaim"&&s.retired&&s.dispatched)return {...s,reclaimed:true};
  return s;
 }
 const seen=new Set(), queue=[initial];let edges=0;
 while(queue.length){
  const s=queue.pop(), key=JSON.stringify(s);if(seen.has(key))continue;seen.add(key);
  for(const e of events){
   const n=step(s,e);edges++;
   if(s.winner!==null&&n.winner!==s.winner)throw Error("terminal outcome changed");
   if(n.dispatched&&n.winner===null)throw Error("premature dispatch");
   if(n.reclaimed&&(!n.retired||!n.dispatched))throw Error("premature reclamation");
   if(["stale","wrong_domain"].includes(e)&&JSON.stringify(s)!==JSON.stringify(n))throw Error("foreign wake mutated state");
   if(e==="resume"&&s.dispatched&&n!==s)throw Error("duplicate dispatch");
   if(e==="reclaim"&&(!s.retired||!s.dispatched)&&n!==s)throw Error("reclaim before cleanup");
   queue.push(n);
  }
 }
 if(seen.size!==16||edges!==128)throw Error("unexpected state space "+seen.size+"/"+edges);
 return {states:seen.size,transitions:edges};
}
console.log(JSON.stringify(check()));
