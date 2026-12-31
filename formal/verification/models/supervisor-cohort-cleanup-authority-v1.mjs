// Independent serialized model, two mixed-domain children and one restart episode.
// Trusted scalar receipts, not actual runtime integration or memory-model proof.
function verify(){
 const assert=(x,m)=>{if(!x)throw Error(m)};
 const cases=[["shared/push","isolated/pull"],["shared/hybrid","untrusted/pull"],["isolated/hybrid","untrusted/push"]];
 const faults=["partial-fence","post-fence-data","wrong-carrier","stale-receipt","foreign-receipt","early-retire","partial-publish","release-quarantine","early-rollback","wrong-episode"];
 // phases: 0 live, 1 fenced/draining, 2 staging, 3 rollback, 4 closed, 5 published.
 // turn: 0 none, 1 ordinary running, 2 suspended, 3 cleanup running.
 // stage: 0 absent, 1 reserved, 2 initialized, 3 quarantined.
 const seed=(turns,debt)=>({phase:0,epoch:1,fence:[0,0],turn:turns,io:debt,pin:[1,0],old:[1,1],stage:[0,0]});
 const clone=s=>({...s,fence:[...s.fence],turn:[...s.turn],io:[...s.io],pin:[...s.pin],old:[...s.old],stage:[...s.stage]});
 function step(s,a,domains,m){
  const t=clone(s),i=a.i,other=1-i,st=s.stage[i],live=s.phase===0;
  if(a.epoch!==s.epoch&&m!=="wrong-episode")return null;
  if(a.actor!==i&&m!=="foreign-receipt")return null;
  if(a.g!==1&&m!=="stale-receipt")return null;
  const carrier=a.carrier===domains[i].split("/")[0];
  switch(a.op){
   case "fence":if(!live)return null;t.phase=1;t.fence=m==="partial-fence"?[1,0]:[1,1];break;
   case "data":if((!live&&m!=="post-fence-data")||s.turn[i]!==0||!s.old[i]||!carrier)return null;t.turn[i]=1;break;
   case "suspend":if(!live||s.turn[i]!==1)return null;t.turn[i]=2;break;
   case "resume":if(!live||s.turn[i]!==2||(!carrier&&m!=="wrong-carrier"))return null;t.turn[i]=1;break;
   case "cleanup":if(s.phase!==1||!s.fence[i]||![1,2].includes(s.turn[i])||(!carrier&&m!=="wrong-carrier"))return null;t.turn[i]=3;break;
   case "finish":if(!((live&&s.turn[i]===1)||(s.phase===1&&s.turn[i]===3)))return null;t.turn[i]=0;break;
   case "ack":if(!s.io[i]||!s.old[i])return null;t.io[i]=0;break;
   case "unpin":if(!s.pin[i]||!s.old[i])return null;t.pin[i]=0;break;
   case "retire":if(s.phase!==1||!s.old[i]||((s.turn[i]||s.io[i]||s.pin[i])&&m!=="early-retire"))return null;t.old[i]=0;break;
   case "stage":if(s.phase!==1||s.old.some(Boolean))return null;t.phase=2;t.stage=[1,1];break;
   case "init":if(s.phase!==2||st!==1)return null;t.stage[i]=2;break;
   case "publish":if(s.phase!==2||(!(s.stage.every(x=>x===2))&&m!=="partial-publish"))return null;t.phase=5;t.epoch=2;t.stage=[0,0];t.old=[1,1];t.fence=[0,0];break;
   case "abort":if(s.phase!==2)return null;t.phase=3;break;
   case "dispose":if(s.phase!==3||![1,2].includes(st)||(i===0&&s.stage[other]!==0&&m!=="early-rollback"))return null;t.stage[i]=0;break;
   case "fail-dispose":if(s.phase!==3||![1,2].includes(st)||i===0&&s.stage[other]!==0)return null;t.stage[i]=m==="release-quarantine"?0:3;break;
   case "reap":if(s.phase!==3||st!==3||i===0&&s.stage[other]!==0)return null;t.stage[i]=0;break;
   case "close":if(s.phase!==3||s.stage.some(Boolean))return null;t.phase=4;break;
   default:throw Error("unknown op");
  }
  return t;
 }
 const ops=["fence","data","suspend","resume","cleanup","finish","ack","unpin","retire","stage","init","publish","abort","dispose","fail-dispose","reap","close"];
 function* actions(s,d){for(let i=0;i<2;i++)for(const op of ops){const a={op,i,actor:i,g:1,epoch:s.epoch,carrier:d[i].split("/")[0]};yield a;yield {...a,actor:1-i};yield {...a,g:0};yield {...a,epoch:s.epoch===1?2:1};if(["resume","cleanup","data"].includes(op))yield {...a,carrier:"foreign"};}}
 function check(s,a,t,d){
  const i=a.i;assert(a.actor===i&&a.g===1,"exact actor generation receipt");assert(a.epoch===s.epoch,"exact episode");
  if(a.op==="fence")assert(t.fence.every(Boolean),"atomic cohort fence");
  if(a.op==="data"||a.op==="resume")assert(s.phase===0,"no ordinary execution after fence");
  if(["data","resume","cleanup"].includes(a.op))assert(a.carrier===d[i].split("/")[0],"carrier isolation");
  if(a.op==="cleanup")assert(t.turn[i]===3&&s.phase===1,"cleanup-only turn");
  if(a.op==="retire")assert(!s.turn[i]&&!s.io[i]&&!s.pin[i],"physical quiescence");
  if(a.op==="stage")assert(!s.old.some(Boolean)&&t.stage.every(x=>x===1),"reserve unpublished cohort");
  if(a.op==="publish")assert(s.stage.every(x=>x===2)&&t.epoch===s.epoch+1&&t.old.every(Boolean),"atomic initialized publication");
  if(a.op==="fail-dispose")assert(t.stage[i]===3,"failed cleanup retains quota");
  if(["dispose","reap"].includes(a.op)&&i===0)assert(s.stage[1]===0,"reverse rollback");
  assert(t.old.filter(Boolean).length+t.stage.filter(Boolean).length<=2,"cohort retained slot budget");
  for(let j=0;j<2;j++)assert(t.old[j]||!t.turn[j]&&!t.io[j]&&!t.pin[j],"no reclaimed live obligations");
  if(t.phase===1)assert(t.fence.every(Boolean),"fenced cohort");
  if(t.phase===2||t.phase===3)assert(!t.old.some(Boolean),"staged cohort invisible");
  if(t.phase===4)assert(!t.stage.some(Boolean)&&!t.old.some(Boolean),"closed clean");
 }
 function explore(d,m=""){
  const q=[],seen=new Set();let attempts=0,accepted=0,published=0,quarantine=0,cleanup=0;
  for(const a of [0,1,2])for(const b of [0,1,2]){const s=seed([a,b],d.map(x=>x.endsWith("/push")?0:1));if(!d[0].startsWith("shared"))s.pin[0]=0;q.push(s);seen.add(JSON.stringify(s))}
  for(let k=0;k<q.length;k++){const s=q[k];if(s.phase===4||s.phase===5)continue;
   for(const a of actions(s,d)){attempts++;const t=step(s,a,d,m);if(!t)continue;accepted++;check(s,a,t,d);if(a.op==="publish")published++;if(a.op==="fail-dispose")quarantine++;if(a.op==="cleanup")cleanup++;
    const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push(t)}assert(q.length<100000,"exploration bound");
   }
  }
  return {domains:d,states:seen.size,attempts,accepted,published,quarantine,cleanup};
 }
 const results=cases.map(d=>explore(d)),detected={};
 for(const m of faults){for(const d of cases){try{explore(d,m)}catch(e){assert(e.message!=="exploration bound",e.message);detected[m]=e.message;break}}assert(detected[m],"mutant survived: "+m)}
 return {scope:"BOUNDED_SERIAL_COHORT_CLEANUP_AUTHORITY",results,totals:Object.fromEntries(["states","attempts","accepted","published","quarantine","cleanup"].map(k=>[k,results.reduce((n,r)=>n+r[k],0)])),detected};
}
console.log(JSON.stringify(verify(),null,2));
