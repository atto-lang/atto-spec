// HOST_ONLY bounded abstract model of one owner-driven required i64 operation.
// Capacity one, one external read/write peer and delayed advisory notifications.
// Cancellation is advisory until observed at owner admission to a commit attempt.
// Model does not prove native memory ordering, fairness, allocation or guest lowering.
function explore(read,mode,mutant=""){
  const initial={items:read?0:1,produced:read?0:1,consumed:0,commits:0,closed:false,cancel:false,armed:false,wake:true,queued:0,pc:0,outcome:"pending",retired:false,stored:false};
  const seen=new Set([JSON.stringify(initial)]),todo=[initial];let edges=0;
  const req=(b,m)=>{if(!b)throw Error(m)};
  while(todo.length){
    const s=todo.pop();
    req(s.produced===s.items+s.consumed,"payload conservation");
    req(s.commits<=1,"duplicate commit");
    req(s.outcome!=="cancelled"||s.commits===0,"committed result cancelled");
    req(!s.retired||(s.outcome!=="pending"&&s.pc===0),"retirement before publication");
    req(s.stored===(read&&mode==="value"&&s.commits===1),"successful payload disposition");
    const visible=s.stored&&(s.retired||mutant==="early_value");
    req(!visible||s.retired,"value published before retirement");
    const actionable=s.closed||s.cancel||(read?s.items===1:s.items===0);
    if(s.outcome==="pending"&&s.pc===0&&!s.wake&&!s.queued)req(!actionable||s.cancel,"lost readiness wake");
    const add=f=>{const t={...s};f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
    const notify=(t,terminal=false)=>{if(t.armed&&t.outcome==="pending"&&(!terminal||mutant!=="drop_close"))t.queued++;};
    if(read&&!s.closed&&!s.items&&s.produced<1)add(t=>{t.items++;t.produced++;notify(t);});
    if(!read&&s.items)add(t=>{t.items--;t.consumed++;notify(t);});
    if(!s.closed)add(t=>{t.closed=true;notify(t,true);});
    if(!s.cancel)add(t=>{t.cancel=true;if(mutant==="cancel_committed"&&t.outcome==="ok"&&!t.retired)t.outcome="cancelled";});
    if(s.queued)add(t=>{t.queued--;if(t.outcome==="pending")t.wake=true;});
    if(s.outcome==="pending"&&s.pc===0&&(s.wake||s.cancel))add(t=>{t.pc=1;});
    if(s.pc===1)add(t=>{
      if(t.cancel){t.outcome="cancelled";t.armed=false;t.pc=3;}
      else{t.armed=true;t.pc=2;t.wake=false;}
    });
    if(s.pc===2)add(t=>{
      const ready=read?t.items===1:!t.closed&&t.items===0;
      if(ready){
        t.commits++;t.outcome="ok";
        if(read){t.items--;t.consumed++;if(mode==="value"&&mutant!=="drop_value")t.stored=true;}
        else{t.items++;t.produced++;}
        t.armed=false;t.pc=3;
      }else if(t.closed){t.outcome="fault";t.armed=false;t.pc=3;}
      else t.pc=0;
      if(t.pc===3&&mutant==="early_retire")t.retired=true;
    });
    if(s.pc===3)add(t=>{t.pc=0;t.retired=true;});
  }
  return {states:seen.size,edges};
}
function run(){const profiles=[[true,"discard"],[true,"join"],[true,"value"],[false,"discard"],[false,"join"]];const results=profiles.map(([r,m])=>({read:r,mode:m,...explore(r,m)}));const rejected=["early_retire","cancel_committed","drop_value","early_value","drop_close"].map(m=>{try{explore(true,"value",m)}catch(e){return {mutation:m,reason:e.message}}throw Error("mutation survived "+m)});return {profiles:results,states:results.reduce((a,b)=>a+b.states,0),edges:results.reduce((a,b)=>a+b.edges,0),rejected};}
console.log(JSON.stringify(run(),null,2));
