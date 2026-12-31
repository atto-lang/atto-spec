// MODEL_ONLY: immutable physical capacity distinct from requested size, two classes, bounded arena and generations. Counts across different reachable state spaces are not workload benchmarks.
function suite(){
 const cap=4, sizes=[1,2], maxGen=2;
 function explore(mode="best"){
  const initial={bump:0,slots:[]},q=[initial],seen=new Set([JSON.stringify(initial)]);
  let edges=0,accepted=0,denied=0,larger=0,retired=0,fragmented=0,slack=0;
  for(let i=0;i<q.length;i++){
   const s=q[i],ops=[...sizes.map(req=>({op:"alloc",req})),...s.slots.flatMap((_,id)=>[1,2].map(gen=>({op:"close",id,gen})))];
   for(const op of ops){
    const t=JSON.parse(JSON.stringify(s));let ok=false;
    if(op.op==="alloc"){
     const candidates=t.slots.map((x,id)=>({x,id})).filter(({x})=>x.phase==="free"&&x.gen<maxGen&&(mode==="exact"?x.capacity===op.req:x.capacity>=op.req)).sort((a,b)=>a.x.capacity-b.x.capacity||a.id-b.id);
     if(candidates.length){
      const x=candidates[0].x;larger+=+(x.capacity>op.req);x.gen++;x.phase="live";x.request=op.req;ok=true;
     }else if(t.bump+op.req<=cap){
      t.slots.push({offset:t.bump,capacity:op.req,request:op.req,gen:1,phase:"live"});t.bump+=op.req;ok=true;
     }else if(t.slots.filter(x=>x.phase==="free").reduce((a,x)=>a+x.capacity,0)>=op.req)fragmented++;
    }else{
     const x=t.slots[op.id];if(x.phase==="live"&&x.gen===op.gen){x.phase=x.gen===maxGen?"retired":"free";x.request=0;retired+=+(x.phase==="retired");ok=true;}
    }
    edges++;accepted+=+ok;denied+=+!ok;
    let backing=0,live=0,free=0,dead=0,requested=0;
    for(let j=0;j<t.slots.length;j++){
     const x=t.slots[j],old=s.slots[j];
     if(x.offset!==backing||!sizes.includes(x.capacity)||x.gen<1||x.gen>maxGen||old&&(old.capacity!==x.capacity||old.offset!==x.offset)||x.phase==="live"&&(x.request<1||x.request>x.capacity)||x.phase!=="live"&&x.request!==0||x.phase==="free"&&x.gen>=maxGen)throw Error("extent invariant");
     backing+=x.capacity; if(x.phase==="live"){live+=x.capacity;requested+=x.request;}else if(x.phase==="free")free+=x.capacity;else if(x.phase==="retired")dead+=x.capacity;else throw Error("phase");
    }
    if(backing!==t.bump||backing>cap||backing!==live+free+dead||requested>live||!ok&&JSON.stringify(t)!==JSON.stringify(s))throw Error("conservation");
    slack+=live-requested;
    const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push(t);}
   }
  }
  return {states:seen.size,edges,accepted,denied,larger,retired,fragmented,slack};
 }
 const exact=explore("exact"),best=explore();
 if(!best.larger||!best.fragmented||!best.slack||exact.larger)throw Error("missing policy witness");
 return {exact,best};
}
console.log(JSON.stringify(suite()));
