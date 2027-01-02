// MODEL_ONLY: one unit, one shared backing slot, trusted atomic abstract operations, no actual slab or Rust refinement. Quarantine retains uncertainty rather than proving reclamation.
function suite(){
 const ops=["alloc-ok","alloc-fail","alloc-contradiction","send","receive","cancel","stop-owner","release-ok","release-fail","release-contradiction","read"];
 const key=JSON.stringify;
 function explore(mut=""){
  const init={p:0,owner:0,logical:0,physical:0,closed:false,q:false},q=[init],seen=new Set([key(init)]);let edges=0,accepted=0,denied=0,quarantines=0;
  for(let i=0;i<q.length;i++)for(const op of ops){
   const s=q[i],t={...s};let ok=false;
   if(!s.q){
    if(op.startsWith("alloc-")&&!s.p&&!s.closed){
     if(op==="alloc-ok"){t.p=1;t.logical=1;t.physical=1;ok=true;}
     if(op==="alloc-fail"&&mut==="publish-failed"){t.p=1;t.logical=1;}
     if(op==="alloc-contradiction"){t.physical=1;t.q=true;}
    }
    if(op==="send"&&s.p===1&&!s.closed){t.p=2;ok=true;}
    if(op==="receive"&&s.p===2){t.p=1;t.owner=1-s.owner;ok=true;}
    if(op==="cancel"&&s.p===2){t.p=1;ok=true;}
    if(op==="stop-owner"&&!s.closed){t.closed=true;if(s.p)t.p=3;ok=true;}
    if(op.startsWith("release-")&&(s.p===1||s.p===3)){
     if(op==="release-ok"){t.p=0;t.logical=0;t.physical=0;ok=true;}
     if(op==="release-fail"){t.q=true;if(mut==="early-debit")t.logical=0;}
     if(op==="release-contradiction"){t.physical=0;t.q=true;}
    }
    if(op==="read"&&s.p===1&&!s.closed)ok=true;
   }else if(mut==="quarantine-bypass"&&op==="read")ok=true;
   edges++;ok?accepted++:denied++;if(!s.q&&t.q)quarantines++;
   const bad=s.q&&(ok||key(s)!==key(t))?"quarantine bypass":!t.q&&t.logical!==t.physical?"healthy ledger mismatch":op==="release-fail"&&s.physical&&t.logical<s.logical?"premature debit":!ok&&!t.q&&key(s)!==key(t)?"denial mutation":null;
   if(bad)return {bad,op,edges};
   const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
  }
  return {states:seen.size,edges,accepted,denied,quarantines};
 }
 const baseline=explore(),mutations=["publish-failed","early-debit","quarantine-bypass"].map(m=>({m,...explore(m)}));
 if(baseline.bad||mutations.some(m=>!m.bad))throw Error(JSON.stringify({baseline,mutations}));return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
