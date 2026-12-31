// MODEL_ONLY: two exact classes, four backing units, two generations, atomic trusted transitions. No emitted allocator or provenance proof.
function suite(){
 const classes=[1,2],limit=4,maxGen=2;
 function explore(mut=""){
  const init={bump:0,slots:[]},key=JSON.stringify,queue=[init],seen=new Set([key(init)]);
  let edges=0,admitted=0,denied=0,fragmentation=0,reuse=0;
  for(let i=0;i<queue.length;i++){
   const s=queue[i];
   const ops=[...classes.map(size=>({op:"alloc",size})),...s.slots.flatMap((_,idx)=>[0,1,2].map(gen=>({op:"close",idx,gen})))];
   for(const op of ops){
    const t=JSON.parse(key(s));let ok=false,receipt=null;
    if(op.op==="alloc"){
     const idx=t.slots.findIndex(x=>x.phase==="free"&&(mut==="wrong_class"||x.size===op.size)&&x.gen<maxGen);
     if(idx>=0){const x=t.slots[idx];x.gen+=mut==="reuse_generation"?0:1;x.phase="live";receipt={idx,gen:x.gen,size:op.size};ok=true;reuse++;}
     else if(s.bump+op.size<=limit){const idx=t.slots.length;t.slots.push({offset:s.bump,size:op.size,gen:1,phase:"live"});t.bump+=op.size;receipt={idx,gen:1,size:op.size};ok=true;}
     else if(s.slots.filter(x=>x.phase==="free").reduce((a,x)=>a+x.size,0)>=op.size)fragmentation++;
    }else{
     const x=t.slots[op.idx];
     if(x.phase==="live"&&x.gen===op.gen){x.phase=x.gen===maxGen?"retired":"free";if(mut==="refund_backing")t.bump-=x.size;ok=true;}
    }
    edges++;ok?admitted++:denied++;
    let end=0;
    for(const x of t.slots){
     if(x.offset!==end||!classes.includes(x.size)||x.gen<1||x.gen>maxGen||x.phase==="free"&&x.gen>=maxGen)return {bad:"extent or generation invariant",op,edges};
     end+=x.size;
    }
    if(end!==t.bump||t.bump>limit||t.bump<s.bump)return {bad:"backing conservation",op,edges};
    if(receipt){const x=t.slots[receipt.idx],old=s.slots[receipt.idx];if(x.size!==receipt.size)return {bad:"cross-class reuse",op,edges};if(old&&x.gen<=old.gen)return {bad:"generation did not advance",op,edges};}
    if(!ok&&key(t)!==key(s))return {bad:"denial mutation",op,edges};
    const k=key(t);if(!seen.has(k)){seen.add(k);queue.push(t);}
   }
  }
  return {states:seen.size,edges,admitted,denied,reuse,fragmentation};
 }
 const baseline=explore(),mutants=["wrong_class","reuse_generation","refund_backing"].map(m=>({m,...explore(m)}));
 if(baseline.bad||!baseline.fragmentation||mutants.some(m=>!m.bad))throw Error(JSON.stringify({baseline,mutants}));
 return {baseline,mutants};
}
console.log(JSON.stringify(suite()));
