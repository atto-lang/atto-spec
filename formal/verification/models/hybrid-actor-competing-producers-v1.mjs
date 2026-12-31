// Bounded abstract interleaving model, not native memory ordering or runtime proof.
function verify(){
  const assert=(b,m)=>{if(!b)throw Error(m)};
  function explore(C,mutant=""){
    const initial={used:0,stopped:false,producers:[{phase:0,seq:0,observed:false},{phase:0,seq:0,observed:false}],queue:[]};
    const key=JSON.stringify,seen=new Set([key(initial)]),states=[initial],kinds=new Set();let edges=0,denials=0;
    const copy=s=>({used:s.used,stopped:s.stopped,producers:s.producers.map(p=>({...p})),queue:s.queue.map(x=>({...x}))});
    function check(s,t,e){
      if(e.deny)assert(key(s)===key(t),"failure atomicity");
      const reserved=t.producers.filter(p=>p.phase===2).length;
      assert(t.used===reserved+t.queue.length,"credit conservation");
      assert(t.used>=0&&t.used<=C,"capacity bound");
      assert(t.producers.every(p=>p.seq>=0&&p.seq<=2),"ticket bounds");
      assert(!t.stopped||(!t.used&&!t.queue.length&&t.producers.every(p=>!p.phase)),"stop fence");
      const identities=t.queue.map(x=>`${x.owner}:${x.ticket}`).concat(t.producers.flatMap((p,i)=>p.phase===2?[`${i}:${p.seq}`]:[]));
      assert(new Set(identities).size===identities.length,"unique in-flight identities");
      if(e.kind==="publish"||e.kind==="cancel"||e.kind==="rollback"){
        assert(e.tokenOwner===e.owner&&s.producers[e.owner].phase===2&&s.producers[e.owner].seq===e.ticket,"exact reservation identity");
      }
      if(e.kind==="publish")assert(t.used===s.used&&t.queue.length===s.queue.length+1,"publication transfers credit");
      if(e.kind==="rollback")assert(t.used===s.used-1&&key(t.queue)===key(s.queue)&&t.producers[e.owner].phase===0,"rollback refunds reservation only");
      if(e.kind==="dispatch")assert(key(t.queue)===key(s.queue.slice(1)),"FIFO removal");
      if(e.kind==="reserve")assert(t.producers[e.owner].seq===s.producers[e.owner].seq+1&&t.used===s.used+1,"reservation linearization");
    }
    for(let cursor=0;cursor<states.length;cursor++){
      const s=states[cursor];
      const emit=(kind,change,meta={})=>{
        const t=copy(s);change(t);check(s,t,{kind,...meta});edges++;kinds.add(kind);if(meta.deny)denials++;
        const k=key(t);if(!seen.has(k)){seen.add(k);states.push(t);assert(states.length<200000,"exploration budget")}
      };
      if(s.stopped){emit("deniedStopped",()=>{},{deny:true});continue;}
      for(let i=0;i<2;i++){
        const p=s.producers[i];
        if(p.phase===0&&p.seq<2)emit("prepare",t=>{t.producers[i].phase=1;t.producers[i].observed=s.used<C});
        if(p.phase===1){
          emit("allocationFailure",t=>{if(mutant==="leakOnFailure")t.used++},{deny:true});
          emit("withdraw",t=>{t.producers[i].phase=0;t.producers[i].observed=false});
          if((mutant==="staleSnapshot"?p.observed:s.used<C)){
            emit("reserve",t=>{t.used++;t.producers[i].phase=2;t.producers[i].seq++;t.producers[i].observed=false},{owner:i});
          }else emit("deniedFull",()=>{},{deny:true});
        }
        for(const tokenOwner of [0,1])for(const ticket of [1,2]){
          const meta={owner:i,tokenOwner,ticket};
          if(p.phase===2&&(p.seq===ticket||mutant==="staleTicket")&&(tokenOwner===i||mutant==="foreignOwner")){
            emit("publish",t=>{t.producers[i].phase=0;t.queue.push({owner:i,ticket});if(mutant==="doubleCharge")t.used++},meta);
            emit("cancel",t=>{t.producers[i].phase=0;t.used-=mutant==="doubleRefund"?2:1},meta);
            emit("rollback",t=>{t.producers[i].phase=0;if(mutant!=="rollbackLeak")t.used--},meta);
          }else emit("deniedStale",()=>{},{deny:true});
        }
      }
      if(s.queue.length)emit("dispatch",t=>{t.queue.shift();t.used--});
      emit("stop",t=>{t.stopped=true;t.used=0;t.queue=[];for(const p of t.producers){p.phase=0;p.observed=false}});
    }
    return {capacity:C,states:states.length,transitions:edges,denials,kinds:[...kinds].sort()};
  }
  const profiles=[1,2,3].map(c=>explore(c)),controls={};
  for(const m of ["staleSnapshot","leakOnFailure","staleTicket","foreignOwner","doubleCharge","doubleRefund","rollbackLeak"]){
    let caught;try{explore(1,m)}catch(e){caught=e.message}
    assert(caught&&caught!=="exploration budget",`mutant survived: ${m}`);controls[m]=caught;
  }
  return {scope:"TWO_PRODUCER_ABSTRACT_INTERLEAVING_ONLY",profiles,states:profiles.reduce((a,b)=>a+b.states,0),transitions:profiles.reduce((a,b)=>a+b.transitions,0),denials:profiles.reduce((a,b)=>a+b.denials,0),controls};
}
console.log(JSON.stringify(verify(), null, 2));
