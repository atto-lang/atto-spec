// Abstract serialized membership authority; not an implementation of Raft.
function verifyMembershipRecovery(){
 const OLD=7, NEW=28, ALL=31;
 const pop=x=>{let n=0;while(x){n+=x&1;x>>>=1;}return n;};
 const dual=q=>pop(q&OLD)>=2&&pop(q&NEW)>=2;
 const initial={durable:0,active:0,up:true,pending:null,permits:[-1,-1]};
 const key=s=>JSON.stringify(s);
 function explore(mutant=""){
  const queue=[{s:initial,parent:-1,action:"start"}],seen=new Set([key(initial)]);
  let edges=0,commits=0,restarts=0,accepted=0,rejected=0,crashes=0,quorumDenials=0;
  function witness(q,action,failure){
   const trace=[action];for(let i=q;i>=0;i=queue[i].parent)trace.push(queue[i].action);
   return {safe:false,failure,states:seen.size,edges,witness:trace.reverse()};
  }
  for(let i=0;i<queue.length;i++){
   const {s}=queue[i];
   let failure=null;
   const step=(t,action,violation="")=>{
    edges++;
    if(violation||t.durable<s.durable||t.durable>s.durable+1||t.active>t.durable){
     failure??=witness(i,action,violation||"phase monotonicity or premature publication");return;
    }
    const k=key(t);if(!seen.has(k)){seen.add(k);queue.push({s:t,parent:i,action});}
   };
   if(!s.up){
    const active=mutant==="rollback-recovery"?0:s.durable;
    step({...s,up:true,active,pending:null},"restart",active!==s.durable?"recovered stale configuration":"");restarts++;
   }else{
    step({...s,up:false,active:-1,pending:null},"crash");crashes++;
    if(s.active===s.durable){
     for(let w=0;w<2;w++){
      const permits=s.permits.slice();permits[w]=s.active;
      step({...s,permits},`issue permit ${w} phase ${s.active}`);
     }
    }
    for(let w=0;w<2;w++){
     const p=s.permits[w];
     if(p<0)continue;
     const ok=mutant==="cached-permit"?true:s.active===s.durable&&p===s.durable;
     if(ok){accepted++;step(s,`accept worker ${w} phase ${p}`,p!==s.durable||s.active!==s.durable?"stale or unpublished phase authorized":"");}
     else rejected++;
    }
    if(s.active===s.durable&&s.durable<2&&!s.pending){
     for(let q=0;q<=ALL;q++){
      const ok=mutant==="old-only"?pop(q&OLD)>=2:dual(q);
      if(!ok){quorumDenials++;continue;}
      const next=mutant==="skip-joint"&&s.durable===0?2:s.durable+1;
      step({...s,pending:{from:s.durable,to:next,q}},`prepare ${s.durable}->${next} mask ${q}`);
     }
    }
    if(s.pending){
     const p=s.pending;
     if(mutant==="publish-before-commit")step({...s,active:p.to},"publish volatile phase");
     if(p.from===s.durable){
      step({...s,durable:p.to,pending:null},`commit ${p.from}->${p.to} mask ${p.q}`,!dual(p.q)?"commit without dual majority":"");commits++;
     }
    }
    if(s.active!==s.durable&&!s.pending)step({...s,active:s.durable},"publish durable phase");
   }
   if(failure)return failure;
  }
  return {safe:true,states:seen.size,edges,commits,restarts,accepted,rejected,crashes,quorumDenials};
 }
 const correct=explore(),controls=["old-only","skip-joint","publish-before-commit","rollback-recovery","cached-permit"].map(mutant=>({mutant,...explore(mutant)}));
 if(!correct.safe||controls.some(x=>x.safe)||!correct.commits||!correct.restarts||!correct.rejected)throw Error(JSON.stringify({correct,controls}));
 return {status:"PASS",correct,controls,scope:"serialized authoritative durable phase, fixed old/new sets, trusted dual-quorum certificate, external cached permits, crash clears volatile state; not distributed Raft or real disk/network proof"};
}
console.log(JSON.stringify(verifyMembershipRecovery()));
