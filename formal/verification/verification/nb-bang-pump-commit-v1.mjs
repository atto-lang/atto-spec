// HOST_ONLY finite reference model: one bounded pump, two ordered values, one sink slot.
// Reservation is non-consuming; commit atomically consumes and publishes.
// No fairness, actual implementation, weak memory, concurrent readers, or rendezvous proof.
// Run with node verification/nb-bang-pump-commit-v1.mjs
function explore(mutant="") {
  // two ordered source values; one destination slot; one required pump.
  // phase 0 pending, 1 reserved, 2 terminal-awaiting-retire, 3 retired.
  const initial={src:[1,2],sink:[],received:[],phase:0,res:0,outcome:"",sourceClosed:false,destClosed:false,quota:1,committed:[],main:true,exited:false};
  const todo=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0;
  const require=(b,msg)=>{if(!b)throw Error(msg)};
  while(todo.length){
    const s=todo.pop();
    require(s.quota===(s.phase===3?0:1),"quota/retirement mismatch");
    require(s.phase===1?s.res===s.src[0]&&s.res!==0:s.res===0,"stale reservation");
    require(s.sink.length<=1,"destination capacity exceeded");
    require(JSON.stringify([...s.received,...s.sink])===JSON.stringify(s.committed),"duplicate/lost committed payload");
    require(JSON.stringify([...s.committed,...s.src])===JSON.stringify([1,2]),"source conservation/order");
    require(!s.exited||(!s.main&&s.phase===3&&s.sink.length===0),"early exit");
    require(s.outcome!=="ok"||(s.sourceClosed&&s.src.length===0),"early pump success");
    if(s.exited)continue;
    const add=(label,f)=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;
      if(label==="cancel"||label==="sink_close")require(JSON.stringify(t.src)===JSON.stringify(s.src)&&JSON.stringify(t.committed)===JSON.stringify(s.committed),"rollback or loss on cancellation/close");
      if(label==="source_close")require(t.destClosed===s.destClosed,"source close propagated to sink");
      if(label==="commit")require(!s.destClosed&&s.phase===1&&s.sink.length===0,"commit without admission");
      const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
    const finish=(t,outcome)=>{t.phase=2;t.res=0;t.outcome=outcome;};
    if(s.main)add("main_return",t=>{t.main=false;});
    if(!s.sourceClosed)add("source_close",t=>{t.sourceClosed=true;if(mutant==="close_sink")t.destClosed=true;});
    if(!s.destClosed)add("sink_close",t=>{t.destClosed=true;if(t.phase<2)finish(t,"closed");});
    if(s.sink.length)add("receive",t=>{t.received.push(t.sink.shift());});
    if(s.phase===0&&s.src.length&&!s.destClosed)add("reserve",t=>{t.phase=1;t.res=t.src[0];});
    if(s.phase===1&&!s.destClosed&&(s.sink.length===0||mutant==="overfill"))add("commit",t=>{const v=t.src.shift();t.sink.push(v);t.committed.push(v);if(mutant==="duplicate")t.sink.push(v);t.res=0;t.phase=0;});
    if(s.phase<2)add("cancel",t=>{if(mutant==="lose_reserved"&&t.res)t.src.shift();if(mutant==="rollback"&&t.sink.length){t.src.unshift(t.sink.pop());t.committed.pop();}finish(t,"cancel");});
    if(s.phase===0&&s.sourceClosed&&(s.src.length===0||mutant==="early_success"))add("finish",t=>finish(t,"ok"));
    if(s.phase===2)add("retire",t=>{t.phase=3;if(mutant!=="quota_leak")t.quota=0;});
    if(!s.main&&s.sink.length===0&&(s.phase===3||mutant==="early_exit"))add("exit",t=>{t.exited=true;});
  }
  return {states:seen.size,edges};
}
function run() {
 const baseline=explore();
 const rejected=["close_sink","overfill","duplicate","lose_reserved","rollback","early_success","quota_leak","early_exit"].map(m=>{try{explore(m);}catch(e){return {m,reason:String(e)};}throw Error("mutation survived "+m);});
 return {baseline,rejected};
}
console.log(JSON.stringify(run(),null,2));
