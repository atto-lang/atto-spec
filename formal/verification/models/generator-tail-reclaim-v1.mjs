// MODEL_ONLY: dedicated contiguous arena; atomic trim with independent drain evidence, global monotone issuance watermark. Reclaims arena capacity, not OS RSS; no mixed-heap or concurrent refinement claim.
function suite(){
 const cap=4,maxGen=4,classes=[1,2];
 const key=JSON.stringify;
 function explore(mut=""){
  const start={bump:0,last:0,slots:[],issued:[]},queue=[start],seen=new Set([key(start)]);
  let edges=0,admit=0,deny=0,trim=0,reclaimed=0,realloc=0,staleChecks=0;
  for(let i=0;i<queue.length;i++){
   const s=queue[i];
   const ops=[...classes.map(size=>({op:"alloc",size})),...s.issued.map(([offset,gen])=>({op:"close",offset,gen})),{op:"trim",drained:true},{op:"trim",drained:false}];
   for(const op of ops){
    const t=JSON.parse(key(s));let ok=false,receipt=null;
    if(op.op==="alloc"){
     if(t.last<maxGen){
      let x=t.slots.find(x=>x.phase==="free"&&x.size===op.size);
      if(!x&&t.bump+op.size<=cap){x={offset:t.bump,size:op.size,phase:"free",gen:0};t.slots.push(x);t.bump+=op.size;}
      if(x){x.phase="live";x.gen=++t.last;receipt=[x.offset,x.gen];ok=true;if(t.issued.some(r=>r[0]===x.offset))realloc++;t.issued.push(receipt);}
     }
    }else if(op.op==="close"){
     const x=t.slots.find(x=>x.offset===op.offset&&x.gen===op.gen&&x.phase==="live");
     if(x){x.phase="free";ok=true;}
    }else if(op.drained||mut==="trim_without_drain"){
     while(t.slots.length&&(t.slots.at(-1).phase==="free"||mut==="trim_live")){
      const x=t.slots.pop();t.bump-=x.size;ok=true;reclaimed+=x.size;
     }
     if(ok){trim++;if(mut==="reset_generation")t.last=0;}
    }
    edges++;admit+=+ok;deny+=+!ok;
    const bad=reason=>({bad:reason,op,state:s,edges});
    if(receipt&&s.issued.some(r=>r[0]===receipt[0]&&r[1]===receipt[1]))return bad("issued identity repeated");
    if(t.last<s.last)return bad("issuance watermark regressed");
    if(op.op==="trim"&&ok&&!op.drained)return bad("no physical drain evidence");
    let end=0;
    for(const x of t.slots){if(x.offset!==end||!classes.includes(x.size)||x.gen<1||x.gen>t.last)return bad("extent invariant");end+=x.size;}
    if(end!==t.bump||end>cap)return bad("backing conservation");
    for(const x of s.slots.filter(x=>x.phase==="live")){
      if(op.op==="close"&&op.offset===x.offset&&op.gen===x.gen)continue;
      if(!t.slots.some(y=>key(y)===key(x)))return bad("live extent changed");
    }
    for(const [offset,gen] of t.issued){
      const old=s.issued.some(r=>r[0]===offset&&r[1]===gen),was=s.slots.some(x=>x.offset===offset&&x.gen===gen&&x.phase==="live");
      if(old&&!was){staleChecks++;if(t.slots.some(x=>x.offset===offset&&x.gen===gen&&x.phase==="live"))return bad("stale identity revived");}
    }
    if(!ok&&key(t)!==key(s))return bad("denial mutated state");
    const k=key(t);if(!seen.has(k)){seen.add(k);queue.push(t);}
   }
  }
  return {states:seen.size,edges,admit,deny,trim,reclaimed,realloc,staleChecks};
 }
 const baseline=explore(),mutants=["reset_generation","trim_live","trim_without_drain"].map(m=>{const r=explore(m);return {m,bad:r.bad,edges:r.edges};});
 if(baseline.bad||!baseline.trim||!baseline.realloc||mutants.some(m=>!m.bad))throw Error("model");
 return {baseline,mutants};
}
console.log(JSON.stringify(suite()));
