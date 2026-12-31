// HOST_ONLY bounded wake-handshake model. Two capacity-one endpoints and two
// produced values. Model separates channel mutation and delayed notification.
// Abstract arm+clear step; not a C++ weak-memory proof, scheduler fairness,
// cancellation proof or proof for other consumers of source values.
function explore(mutant=""){
  // Capacity one endpoints, two produced values, bounded delayed wake batches.
  // Actor's owner turn: arm both endpoints, clear old wake, then atomic probe.
  // Producer/consumer/close may occur between any two transitions.
  const init={source:0,sink:0,produced:0,consumed:0,closed:false,sinkClosed:false,armed:false,wake:true,queued:0,pc:0,outcome:0,transfers:0};
  const stack=[init],seen=new Set([JSON.stringify(init)]);let edges=0,quiet=0;
  const req=(v,m)=>{if(!v)throw Error(m)};
  function actionable(s){return (s.closed&&!s.source)||s.sinkClosed||(s.source&& !s.sink);}
  while(stack.length){
    const s=stack.pop();
    req(s.produced===s.source+s.sink+s.consumed,"payload accounting");
    req(s.transfers===s.sink+s.consumed,"commit accounting");
    if(!s.outcome&&s.pc===0&&!s.queued&&!s.wake){
      quiet++;req(!actionable(s),"lost readiness or terminal wake");
    }
    const add=f=>{const t={...s};f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);stack.push(t);}};
    const notify=(t,terminal=false)=>{if(t.armed&&!t.outcome&&(!terminal||mutant!=="drop_close"))t.queued++;};
    if(!s.closed&&s.produced<2&&!s.source)add(t=>{t.source=1;t.produced++;notify(t);});
    if(s.sink)add(t=>{t.sink=0;t.consumed++;notify(t);});
    if(!s.closed)add(t=>{t.closed=true;notify(t,true);});
    if(!s.sinkClosed)add(t=>{t.sinkClosed=true;notify(t,true);});
    if(s.queued)add(t=>{t.queued--;if(!t.outcome)t.wake=true;});
    if(s.outcome)continue;
    if(s.pc===0&&s.wake)add(t=>{t.pc=1;});
    if(s.pc===1)add(t=>{if(mutant!=="late_arm"){t.armed=true;t.wake=false;}else t.wake=false;t.pc=2;});
    if(s.pc===2)add(t=>{
      if(t.closed&&!t.source){t.outcome=1;t.pc=0;}
      else if(t.sinkClosed){t.outcome=2;t.pc=0;}
      else if(t.source&&!t.sink){t.source=0;t.sink=1;t.transfers++;t.wake=true;t.pc=0;}
      else if(mutant==="clear_after_probe"||mutant==="late_arm")t.pc=3;
      else t.pc=0;
    });
    if(s.pc===3)add(t=>{if(mutant==="late_arm")t.armed=true;if(mutant==="clear_after_probe")t.wake=false;t.pc=0;});
  }
  return {states:seen.size,edges,quiet};
}
function run(){const baseline=explore();const rejected=["late_arm","clear_after_probe","drop_close"].map(m=>{try{explore(m)}catch(e){return {mutation:m,reason:e.message}}throw Error("mutation survived: "+m)});return {baseline,rejected};}
console.log(JSON.stringify(run(),null,2));
