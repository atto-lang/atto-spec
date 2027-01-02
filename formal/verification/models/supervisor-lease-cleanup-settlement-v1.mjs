// Independent bounded reference, not runtime or compiler qualification.
function verify(fault="") {
  // Serialized reference: one child incarnation, two cleanup obligations, one supervisor receipt.
  const assert=(v,m)=>{if(!v)throw Error(m)};
  const seed={phase:"RUNNING",turn:"NONE",debt:[0,0],notice:"RESERVED"};
  // debt: 0 absent, 1 owed, 2 claimed, 3 settled; never reissued in this bounded incarnation.
  const ops=["enter","suspend","resume","leave","allocate","fence","claim","settle","publish","ack","retire"];
  const actions=[];
  for(const op of ops)for(const role of ["child","supervisor","provider"])for(const generation of [1,2])for(const slot of [0,1])actions.push({op,role,generation,slot});
  function step(s,a) {
    if(a.generation!==1&&fault!=="stale-generation")return null;
    const t={...s,debt:[...s.debt]},d=s.debt[a.slot];
    const live=s.phase==="RUNNING",fenced=s.phase==="FENCED";
    switch(a.op){
      case "enter":if((!live&&fault!=="late-data")||a.role!=="child"||s.turn!=="NONE")return null;t.turn="DATA";break;
      case "suspend":if(!live||a.role!=="child"||s.turn!=="DATA")return null;t.turn="SUSPENDED";break;
      case "resume":if(!live||a.role!=="child"||s.turn!=="SUSPENDED")return null;t.turn="DATA";break;
      case "leave":if(a.role!=="child"||s.turn==="NONE"||s.phase==="RETIRED")return null;t.turn="NONE";break;
      case "allocate":if(!live||a.role!=="child"||s.turn!=="DATA"||d!==0)return null;t.debt[a.slot]=1;break;
      case "fence":if(!live||a.role!=="supervisor")return null;t.phase="FENCED";break;
      case "claim":if(!fenced||a.role!=="provider"||d!==1)return null;t.debt[a.slot]=2;break;
      case "settle":if(!fenced||a.role!=="provider"||(d!==2&&!(fault==="unclaimed-settle"&&d===1)&&!(fault==="duplicate-settle"&&d===3)))return null;t.debt[a.slot]=3;break;
      case "publish":if(!fenced||(a.role!=="supervisor"&&fault!=="child-control")||s.notice!=="RESERVED")return null;t.notice="PUBLISHED";break;
      case "ack":if(a.role!=="supervisor"||s.notice!=="PUBLISHED")return null;t.notice="ACKED";break;
      case "retire":if(!fenced||a.role!=="supervisor"||(s.turn!=="NONE"&&fault!=="early-retirement")||(s.debt.some(x=>x===1||x===2)&&fault!=="cleanup-debt")||(s.notice==="RESERVED"&&fault!=="lost-notice"))return null;t.phase="RETIRED";break;
      default:throw Error("unknown operation");
    }
    return t;
  }
  const seen=new Set([JSON.stringify(seed)]),q=[seed],counts={attempts:0,accepted:0,denied:0},coverage={};
  for(let k=0;k<q.length;k++){
    const s=q[k];
    for(const a of actions){
      counts.attempts++;
      const t=step(s,a);
      // Independent admission oracle: explicitly enumerate state/role prerequisites.
      const i=a.slot,child=a.role==="child",supervisor=a.role==="supervisor",provider=a.role==="provider";
      const owed=s.debt.filter(x=>x===1||x===2).length;
      const expected=a.generation===1&&({
        enter:child&&s.phase==="RUNNING"&&s.turn==="NONE",
        suspend:child&&s.phase==="RUNNING"&&s.turn==="DATA",
        resume:child&&s.phase==="RUNNING"&&s.turn==="SUSPENDED",
        leave:child&&s.phase!=="RETIRED"&&s.turn!=="NONE",
        allocate:child&&s.phase==="RUNNING"&&s.turn==="DATA"&&s.debt[i]===0,
        fence:supervisor&&s.phase==="RUNNING",
        claim:provider&&s.phase==="FENCED"&&s.debt[i]===1,
        settle:provider&&s.phase==="FENCED"&&s.debt[i]===2,
        publish:supervisor&&s.phase==="FENCED"&&s.notice==="RESERVED",
        ack:supervisor&&s.notice==="PUBLISHED",
        retire:supervisor&&s.phase==="FENCED"&&s.turn==="NONE"&&owed===0&&s.notice!=="RESERVED"
      })[a.op];
      assert(Boolean(t)===expected,"admission mismatch "+a.op);
      if(!t){counts.denied++;continue;}
      counts.accepted++;coverage[a.op]=(coverage[a.op]||0)+1;
      assert(["RUNNING","FENCED","RETIRED"].indexOf(t.phase)>=["RUNNING","FENCED","RETIRED"].indexOf(s.phase),"phase regressed");
      assert(t.debt.every((v,j)=>v>=s.debt[j]&&v<=s.debt[j]+1),"debt transition");
      if(t.phase==="RETIRED")assert(t.turn==="NONE"&&t.debt.every(x=>x===0||x===3)&&t.notice!=="RESERVED","premature retirement");
      if(s.phase!=="RUNNING")assert(!["enter","suspend","resume","allocate"].includes(a.op),"post-fence DATA");
      if(t.notice!==s.notice)assert(supervisor,"child owns supervisor receipt");
      if(a.op==="publish")assert(t.turn===s.turn&&t.debt.every((v,j)=>v===s.debt[j]),"CONTROL changed cleanup debt");
      if(a.op==="settle")assert(t.notice===s.notice&&t.turn===s.turn,"cleanup changed control or turn");
      const key=JSON.stringify(t);
      if(!seen.has(key)){seen.add(key);q.push(t);assert(q.length<10000,"state bound exceeded");}
    }
  }
  assert(ops.every(op=>coverage[op]>0),"vacuous coverage");
  assert(q.some(s=>s.phase==="RETIRED"&&s.notice==="PUBLISHED"&&s.debt.every(x=>x===3)),"no retired pending receipt state");
  assert(q.some(s=>s.phase==="FENCED"&&s.notice==="ACKED"&&s.debt.every(x=>x===2)),"no independent CONTROL progress with debt");
  return {scope:"BOUNDED_SERIAL_SUPERVISOR_LEASE_AND_CLEANUP",states:seen.size,...counts,coverage};
}
const baseline=verify(), detected={};
for(const fault of ["stale-generation","late-data","child-control","unclaimed-settle","duplicate-settle","early-retirement","lost-notice","cleanup-debt"]) {
  try { verify(fault); } catch(e) { if(!e.message.startsWith("admission mismatch ")) throw e; detected[fault]=e.message; }
  if(!detected[fault]) throw Error("surviving mutation "+fault);
}
console.log(JSON.stringify({baseline,detected},null,2));
