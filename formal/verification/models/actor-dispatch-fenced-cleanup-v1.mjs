// Independent serialized reference; not production runtime or memory-order proof.
function explore(fault=""){
  // Model only: one incarnation, two non-reused dispatch tickets, two physical workers,
  // one pre-existing cleanup obligation and one independently owned supervisor notice.
  // Every transition is atomic; no Java/native memory ordering or implementation refinement.
  const seed={phase:0,next:1,queued:0,lane:0,worker:0,stage:0,debt:1,notice:0};
  // phase 0 live,1 fenced,2 retired; stage 0 queued/claimed,1 executing,2 callback returned
  // debt 1 outstanding,2 settled; notice 0 reserved,1 published,2 acknowledged.
  const ops=["queueData","queueCleanup","claim","invoke","finish","exit","fence","settle","retire","discard","publish","ack"];
  const actions=ops.flatMap(op=>[1,2].flatMap(ticket=>[1,2].flatMap(worker=>["actor","supervisor"].map(role=>({op,ticket,worker,role})))));
  const key=JSON.stringify,seen=new Set([key(seed)]),q=[seed],hits={};let attempts=0,accepted=0;
  function step(s,a){
    const t={...s},valid=a.ticket===s.queued,owner=a.worker===s.worker,supervisor=a.role==="supervisor";
    switch(a.op){
      case "queueData":case "queueCleanup":{
        const cleanup=a.op==="queueCleanup";
        if(supervisor||s.queued||s.worker||a.ticket!==s.next||s.next>2||
           (cleanup?s.phase!==1||s.debt!==1&&fault!=="debtless-cleanup":s.phase!==0&&fault!=="late-data"))return null;
        t.queued=a.ticket;t.lane=cleanup?2:1;t.next++;break;
      }
      case "claim":if(supervisor||!s.queued||(!valid&&fault!=="stale-claim")||s.worker||s.phase===2||s.lane===1&&s.phase!==0)return null;t.worker=a.worker;break;
      case "invoke":if(supervisor||!valid||!s.worker||(!owner&&fault!=="foreign-invoke")||(s.stage!==0&&fault!=="duplicate-invoke")||s.lane===1&&s.phase!==0&&fault!=="late-invoke")return null;t.stage=1;break;
      case "finish":if(supervisor||!valid||!s.worker||!owner||s.stage!==1)return null;t.stage=2;break;
      case "exit":if(supervisor||!valid||!s.worker||!owner||(s.stage===1&&fault!=="early-exit"))return null;t.worker=0;t.queued=0;t.lane=0;t.stage=0;break;
      case "fence":if(!supervisor||s.phase!==0)return null;t.phase=1;break;
      case "settle":if(supervisor||s.phase!==1||s.debt!==1||!valid||!s.worker||!owner||s.lane!==2||s.stage!==1)return null;t.debt=2;break;
      case "publish":if((!supervisor&&fault!=="actor-publish")||s.phase!==1||s.notice!==0)return null;t.notice=1;break;
      case "ack":if(!supervisor||s.notice!==1)return null;t.notice=2;break;
      case "retire":if(!supervisor||s.phase!==1||s.queued||s.worker||(s.debt!==2&&fault!=="early-retire")||(s.notice===0&&fault!=="lost-notice"))return null;t.phase=2;break;
      case "discard":if(supervisor||!valid||!s.queued||s.worker||s.phase!==1||s.lane!==1)return null;t.queued=0;t.lane=0;break;
      default:throw Error("unknown operation");
    }
    return t;
  }
  const assert=(b,m)=>{if(!b)throw Error(m)};
  for(let i=0;i<q.length;i++){
    const s=q[i];
    for(const a of actions){
      attempts++;const t=step(s,a);if(!t)continue;accepted++;hits[a.op]=(hits[a.op]||0)+1;
      assert(t.phase>=s.phase,"phase regression");assert(t.debt>=s.debt,"debt reissued");assert(t.notice>=s.notice,"notice regression");
      assert(!t.worker||t.queued!==0,"carrier requires ticket");assert(!t.stage||t.worker!==0,"callback requires carrier");
      assert(t.phase!==2||(!t.worker&&!t.queued&&t.debt===2&&t.notice!==0),"premature retirement");
      if(a.op==="queueData")assert(s.phase===0,"DATA queued after fence");
      if(a.op==="queueCleanup")assert(s.phase===1&&s.debt===1,"cleanup requires debt");
      if(["claim","invoke","finish","exit","settle","discard"].includes(a.op))assert(a.ticket===s.queued,"stale ticket");
      if(["invoke","finish","exit","settle"].includes(a.op))assert(a.worker===s.worker,"foreign worker");
      if(a.op==="invoke"){assert(s.stage===0,"duplicate callback");assert(s.lane===2||s.phase===0,"DATA callback after fence");}
      if(a.op==="exit")assert(s.stage!==1,"carrier released during callback");
      if(a.op==="settle")assert(s.phase===1&&s.lane===2&&s.debt===1&&s.stage===1,"cleanup settlement authority");
      if(t.notice!==s.notice)assert(a.role==="supervisor","actor changed CONTROL notice");
      if(["publish","ack"].includes(a.op))assert(t.debt===s.debt&&t.worker===s.worker&&t.stage===s.stage,"CONTROL modifies physical ownership");
      const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);assert(q.length<100000,"exploration bound");}
    }
  }
  assert(ops.every(x=>hits[x]),"missing coverage");
  assert(q.some(s=>s.phase===2&&s.notice===1),"no retirement with pending supervisor notice");
  assert(q.some(s=>s.phase===1&&s.notice===2&&s.debt===1&&s.worker!==0),"no independent supervisor progress");
  return {states:seen.size,attempts,accepted,denied:attempts-accepted,hits};
}
function verify(){
 const baseline=explore(),mutants={};
 for(const fault of ["debtless-cleanup","late-data","stale-claim","foreign-invoke","duplicate-invoke","late-invoke","early-exit","actor-publish","early-retire","lost-notice"]){
  try{explore(fault)}catch(e){if(/missing coverage|no retirement|no independent|exploration bound/.test(e.message))throw e;mutants[fault]=e.message;}
  if(!mutants[fault])throw Error("surviving defect "+fault);
 }
 return {scope:"MODEL_ONLY_DISPATCH_FENCED_CLEANUP",baseline,mutants};
}
console.log(JSON.stringify(verify()));
