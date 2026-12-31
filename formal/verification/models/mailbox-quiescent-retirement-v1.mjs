// MODEL_ONLY. Independent finite-state lifecycle oracle; not production semantics or runtime refinement.
// Close policy in this profile: cancel all reserved/queued work; allow running work to finish.
// Two one-shot producers; one dispatcher; one observer; one unit of backing charge.
// No FIFO, weak-memory, liveness, generation-reuse or actual allocator claim.
const explore = function explore(mut="none") {
  // Model-only: two one-shot senders, one dispatcher, separate writer and observer pins.
  const init={phase:"open", slots:[0,0], writers:[0,0], settled:[0,0], observer:0, charge:1};
  const actions=["close","done","pin","unpin","reclaim","fail_reclaim",...Array.from({length:2},(_,i)=>["reserve","publish","cancel","writer_exit","dispatch","finish"].map(a=>a+":"+i)).flat()];
  const copy=s=>JSON.parse(JSON.stringify(s));
  const terminal=x=>x===4||x===5;
  const quiet=s=>s.slots.every(x=>x===0||terminal(x));
  const noPins=s=>s.observer===0&&s.writers.every(x=>x===0);
  const key=JSON.stringify;
  const step=(s,a)=>{
    const t=copy(s), [op,raw]=a.split(":"), i=Number(raw), x=s.slots[i];
    switch(op){
      case "reserve": if((s.phase!=="open"&&!(mut==="late_admit"&&s.phase==="closed"))||x!==0)return null; t.slots[i]=1;t.writers[i]=1;break;
      case "publish": if(s.phase!=="open"||x!==1)return null;t.slots[i]=2;break;
      case "cancel": if(x!==1&&x!==2&&!(mut==="double_settle"&&terminal(x)))return null;t.slots[i]=5;t.settled[i]++;break;
      case "writer_exit": if(!s.writers[i]||x===1)return null;t.writers[i]=0;break;
      case "dispatch": if(s.phase!=="open"||x!==2||s.slots.includes(3))return null;t.slots[i]=3;break;
      case "finish": if(x!==3)return null;t.slots[i]=4;t.settled[i]++;break;
      case "close": if(s.phase!=="open")return null;t.phase="closed";break;
      case "done": if(s.phase!=="closed"||(!quiet(s)&&mut!=="early_done"))return null;t.phase="done";break;
      case "pin": if(s.phase!=="open"||s.observer)return null;t.observer=1;break;
      case "unpin": if(!s.observer)return null;t.observer=0;break;
      case "reclaim": if(s.phase!=="done"||(!noPins(s)&&mut!=="early_free"))return null;t.phase="retired";t.charge=0;break;
      case "fail_reclaim": if(s.phase!=="done"||!noPins(s))return null;t.phase="quarantined";if(mut==="early_debit")t.charge=0;break;
      default:throw Error(op);
    }
    return t;
  };
  const check=(s,a,t)=>{
    if(a.startsWith("reserve")&&s.phase!=="open")return "admission after close";
    if(t.slots.some((x,i)=>t.settled[i]!==Number(terminal(x))))return "settlement cardinality";
    if(["done","retired","quarantined"].includes(t.phase)&&!quiet(t))return "completion before settlement";
    if(t.phase==="retired"&&!noPins(t))return "reclaim with outstanding pin";
    if(t.charge!==Number(t.phase!=="retired"))return "physical charge lost";
    if(t.slots.filter(x=>x===3).length>1)return "concurrent dispatcher";
    if(["retired","quarantined"].includes(s.phase))return "terminal state mutated";
    return null;
  };
  const seen=new Map([[key(init),{s:init,trace:[]}]]), queue=[...seen.values()];let edges=0, enabled=0, denied=0, donePinned=0, retired=0, quarantined=0;
  for(let j=0;j<queue.length;j++){
    const {s,trace}=queue[j];
    if(s.phase==="done"&&!noPins(s))donePinned++;
    if(s.phase==="retired")retired++;
    if(s.phase==="quarantined")quarantined++;
    for(const a of actions){edges++; const t=step(s,a);if(t===null){denied++;continue;}enabled++;
      const bad=check(s,a,t);if(bad)return {bad,trace:[...trace,a],states:seen.size,edges};
      const k=key(t);if(!seen.has(k)){const rec={s:t,trace:[...trace,a]};seen.set(k,rec);queue.push(rec);}
    }
  }
  return {states:seen.size,edges,enabled,denied,donePinned,retired,quarantined};
};
const baseline = explore();
const mutants = ['late_admit','double_settle','early_done','early_free','early_debit'].map(m=>({m,...explore(m)}));
if(baseline.bad || !baseline.donePinned || !baseline.retired || !baseline.quarantined || mutants.some(m=>!m.bad)) throw Error(JSON.stringify({baseline,mutants}));
console.log(JSON.stringify({baseline,mutants}));
