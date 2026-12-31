// Deferred cancellation reference; no implementation or liveness proof.
function runDeferredModel(){
  // MODEL_ONLY: one directed subscription, serialized abstract operations.
  // close/retire include completed cleanup; callback capture and invocation are separate.
  const fresh={phase:"fresh",sourceRetired:false,targetRetired:false,cancelled:false,barrier:false,sourceMember:false,targetMember:false,captured:0,invoked:0,targetCancelled:false};
  const actions=["admit","cancel","release-barrier","close","retire-source","retire-target","capture","invoke"];
  const active=s=>s.phase==="registered"||s.phase==="pending";
  function transition(s,a,m="none"){
    const n={...s};
    const unlink=()=>{n.sourceMember=false;n.targetMember=false};
    const close=()=>{n.phase="closed";unlink()};
    const queue=()=>{n.phase="pending";n.sourceMember=false};
    switch(a){
      case "admit":
        if(s.phase==="fresh"&&(!s.sourceRetired&&!s.targetRetired||m==="admit-retired")){
          n.targetMember=true;
          if(s.cancelled&&s.barrier)queue();
          else {n.phase="registered";n.sourceMember=true;}
        }break;
      case "cancel":
        if(!s.sourceRetired&&!s.cancelled){
          n.cancelled=true;
          if(m==="early-queue"&&s.phase==="registered")queue();
        }break;
      case "release-barrier":
        if(s.cancelled&&!s.barrier){n.barrier=true;if(s.phase==="registered")queue();}
        break;
      case "close":
        if(active(s)&&!(m==="ignore-pending-close"&&s.phase==="pending")||m==="revoke-captured"&&s.phase==="captured")close();
        break;
      case "retire-source":
        n.sourceRetired=true;
        if(s.phase==="registered"&&(!s.cancelled||m==="drop-prebarrier-observer"))close();
        break;
      case "retire-target":
        n.targetRetired=true;
        if(active(s))close();
        break;
      case "capture":
        if(s.phase==="pending"){
          n.phase="captured";n.captured++;unlink();
          if(m==="retain-target")n.targetMember=true;
        }break;
      case "invoke":
        if(s.phase==="captured"||m==="duplicate-invoke"&&s.phase==="delivered"){
          n.phase="delivered";n.invoked++;
          if(!s.targetRetired||m==="revive-retired")n.targetCancelled=true;
        }break;
    }
    return n;
  }
  function violation(s,a,n){
    if(n.phase==="registered"!==n.sourceMember||active(n)!==n.targetMember)return "membership";
    if(a==="admit"&&(s.sourceRetired||s.targetRetired)&&s.phase==="fresh"&&n.phase!=="fresh")return "retired-admission";
    if(n.phase==="pending"&&(!n.cancelled||!n.barrier))return "revocation-barrier";
    if(a==="close"&&active(s)&&n.phase!=="closed")return "revocable-pending";
    if(a==="retire-source"&&s.phase==="registered"&&s.cancelled&&!s.barrier&&n.phase!=="registered")return "prebarrier-observer";
    if(n.captured!==Number(n.phase==="captured"||n.phase==="delivered"))return "capture-conservation";
    if(n.invoked!==Number(n.phase==="delivered")||n.invoked>n.captured)return "at-most-once";
    if(a==="invoke"&&s.targetRetired&&!s.targetCancelled&&n.targetCancelled)return "retired-target";
    if(n.targetCancelled&&n.invoked!==1)return "effect-before-invoke";
    if(s.targetCancelled&&!n.targetCancelled)return "monotonic-target";
    return null;
  }
  function explore(m){
    const key=s=>JSON.stringify(s),seen=new Set([key(fresh)]),q=[{s:fresh,trace:[]}],witnesses={};
    let transitions=0;
    for(let i=0;i<q.length;i++){
      const {s,trace}=q[i];
      for(const a of actions){
        const n=transition(s,a,m);transitions++;
        const why=violation(s,a,n);if(why)return {states:seen.size,transitions,why,witness:[...trace,a]};
        const record=(k,ok)=>{if(ok&&!witnesses[k])witnesses[k]=[...trace,a]};
        record("closePending",s.phase==="pending"&&a==="close"&&n.phase==="closed");
        record("lateAdmission",s.phase==="fresh"&&s.barrier&&a==="admit"&&n.phase==="pending");
        record("retireBeforeCapture",s.phase==="pending"&&a==="retire-target"&&n.phase==="closed");
        record("retireAfterCapture",s.phase==="captured"&&s.targetRetired&&a==="invoke"&&!n.targetCancelled&&n.invoked===1);
        record("prebarrierSurvives",s.phase==="registered"&&s.sourceRetired&&a==="release-barrier"&&n.phase==="pending");
        record("closeAfterCapture",s.phase==="captured"&&a==="close"&&n.phase==="captured");
        record("normalDelivery",a==="invoke"&&n.targetCancelled&&!s.targetCancelled);
        const k=key(n);if(!seen.has(k)){seen.add(k);q.push({s:n,trace:[...trace,a]})}
      }
    }
    if(Object.keys(witnesses).length!==7)throw Error("vacuity "+JSON.stringify(witnesses));
    return {states:seen.size,transitions,witnesses};
  }
  const baseline=explore("none");if(baseline.why)throw Error(JSON.stringify(baseline));
  const expected={"admit-retired":"retired-admission","early-queue":"revocation-barrier","ignore-pending-close":"revocable-pending","revoke-captured":"capture-conservation","drop-prebarrier-observer":"prebarrier-observer","retain-target":"membership","duplicate-invoke":"at-most-once","revive-retired":"retired-target"};
  const mutants={};for(const [m,why] of Object.entries(expected)){const r=explore(m);if(r.why!==why)throw Error(m+" "+JSON.stringify(r));mutants[m]=r}
  return {scope:"MODEL_ONLY",baseline,mutants};
}
console.log(JSON.stringify(runDeferredModel()));
