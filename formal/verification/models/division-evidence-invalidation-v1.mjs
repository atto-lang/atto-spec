// Bounded signed 8-bit boundary representatives; no compiler refinement claim.
function verifyDivisionEvidence() {
  // Restricted abstract certificate model. The independent oracle operates on concrete values.
  const values=[-128,-1,0,1,127];
  const min=-128;
  const safe=(a,b)=>b!==0 && !(a===min && b===-1);
  function initial(a,b,guard){
    return {a,b,x:0,y:0,e:0,proof:guard&&safe(a,b)?[0,0,0]:null};
  }
  function transition(s,op,v){
    const t={...s};
    if(op==="write-a"){t.a=v;t.x++;}
    if(op==="write-b"){t.b=v;t.y++;}
    if(op==="suspend"){t.a=v;t.b=v;t.e++;}
    return t;
  }
  function admitted(s,mutant){
    if(mutant==="nonzero-only")return s.b!==0;
    const p=s.proof;
    return !!p&&(mutant==="stale-write"||(p[0]===s.x&&p[1]===s.y))&&(mutant==="stale-suspend"||p[2]===s.e);
  }
  let checks=0,accepted=0,denied=0,joins=0;
  const witnesses={};
  const record=(key,s)=>{if(!witnesses[key])witnesses[key]=s;};
  const states=[];
  for(const a of values)for(const b of values)for(const guard of [false,true]){
    const s=initial(a,b,guard);
    for(const op of ["identity","write-a","write-b","suspend"])for(const v of values){
      const t=transition(s,op,v);
      const ok=admitted(t,"correct");
      checks++;if(ok)accepted++;else denied++;
      if(ok&&!safe(t.a,t.b))throw Error("unsafe single-path admission");
      for(const m of ["nonzero-only","stale-write","stale-suspend"])
        if(admitted(t,m)&&!safe(t.a,t.b))record(m,{a,b,guard,op,v,after:t});
      states.push(t);
    }
  }
  // Each path is a possible predecessor of a division site. No path may
  // authorize another predecessor. Require identical evidence identities.
  for(const l of states)for(const r of states){
    const same=l.x===r.x&&l.y===r.y&&l.e===r.e;
    const la=admitted(l,"correct"),ra=admitted(r,"correct");
    const ok=same&&la&&ra;
    joins++;
    if(ok&&(!safe(l.a,l.b)||!safe(r.a,r.b)))throw Error("unsafe join admission");
    if(same&&(la||ra)&&(!safe(l.a,l.b)||!safe(r.a,r.b)))record("union-join",{l,r});
  }
  for(const m of ["nonzero-only","stale-write","stale-suspend","union-join"])if(!witnesses[m])throw Error("missing defect witness "+m);
  if(!accepted||!denied)throw Error("vacuous");
  return {scope:"MODEL_ONLY",checks,accepted,denied,joins,witnesses};
}
console.log(JSON.stringify(verifyDivisionEvidence()));
