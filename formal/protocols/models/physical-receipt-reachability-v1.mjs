function verify() {
  // MODEL_ONLY: two slots, max serial 2, independently draining physical and
  // logical debt. Atomic actions, authenticated physical driver, no fairness.
  const fresh=()=>({seal:false,fail:false,retired:false,slots:[{g:0,p:0,d:0},{g:0,p:0,d:0}]});
  // p: 0 free, 1 live, 2 cancelled, 3 quarantined; d: physical debt.
  const key=s=>JSON.stringify(s);
  const clone=s=>JSON.parse(key(s));
  const invariant=s=>s.slots.every(x=>x.g>=0&&x.g<=2&&((x.p===0)===(x.d===0))&&(!x.p||x.g>0)&& (x.p!==3||s.fail))&&(!s.retired||(s.seal&&!s.fail&&s.slots.every(x=>x.p===0&&x.d===0)));
  const allActions=[];
  for(let slot=0;slot<2;slot++){
    allActions.push({op:"issue",slot});
    for(let ticket=0;ticket<2;ticket++)for(let serial=0;serial<=2;serial++)for(const op of ["cancel","settle","quarantine"])allActions.push({op,slot,ticket,serial});
  }
  allActions.push({op:"seal"},{op:"retire"});
  function step(s,a,mut){
    if(s.retired)return null;
    const t=clone(s);
    if(a.op==="seal"){if(s.seal)return null;t.seal=true;return t}
    if(a.op==="retire"){
      if(!s.seal||s.fail||!s.slots.every(x=>mut==="cancel_is_free"?x.p===0||x.p===2:x.p===0&&x.d===0))return null;
      t.retired=true;return t;
    }
    const x=s.slots[a.slot],y=t.slots[a.slot];
    if(a.op==="issue"){
      if(s.fail||s.seal||x.p!==0||(x.g===2&&mut!=="wrap"))return null;
      y.g=(x.g+1)%3;y.p=1;y.d=1;return t;
    }
    if((mut!=="ignore_slot"&&a.slot!==a.ticket)||(mut!=="ignore_serial"&&x.g!==a.serial))return null;
    if(a.op==="cancel"&&!s.fail&&x.p===1){y.p=2;if(mut==="cancel_drops_debt")y.d=0;return t}
    if(a.op==="settle"&&!s.fail&&(x.p===1||x.p===2)){y.p=0;y.d=0;return t}
    if(a.op==="quarantine"&&(x.p===1||x.p===2)){y.p=3;t.fail=true;return t}
    return null;
  }
  function explore(mut){
    const q=[fresh()], seen=new Set([key(q[0])]);let edges=0,retired=0,postSeal=0;
    for(let i=0;i<q.length;i++){
      const s=q[i];if(s.retired)retired++;
      for(const a of allActions){
        const t=step(s,a,mut);if(!t)continue;edges++;
        const x=s.slots[a.slot],y=t.slots[a.slot];
        const bad=!invariant(t)||(s.fail&&!t.fail)||(s.seal&&!t.seal)||
          (a.op==="issue"&&(s.seal||s.fail||y.g<=x.g))||
          (["cancel","settle","quarantine"].includes(a.op)&&(a.slot!==a.ticket||x.g!==a.serial))||
          (x&&key(s.slots[1-a.slot])!==key(t.slots[1-a.slot]))||
          (a.op==="cancel"&&y.d!==x.d);
        if(bad)return {mutant:mut,detected:true,states:seen.size,edges,action:a};
        if(s.seal&&a.op==="settle")postSeal++;
        const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t)}
      }
    }
    return {mutant:mut,detected:false,states:seen.size,edges,retired,postSeal};
  }
  const base=explore("none");
  if(base.detected||!base.retired||!base.postSeal)throw Error("base invariant or feasibility failure");
  const controls=["ignore_slot","ignore_serial","wrap","cancel_drops_debt","cancel_is_free"].map(explore);
  if(controls.some(x=>!x.detected))throw Error("surviving mutant");
  return {scope:"MODEL_ONLY",base,controls};
}
console.log(JSON.stringify(verify()));
