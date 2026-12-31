// MODEL_ONLY: bounded two actors/two slots; separate caller, receipt issuer, generation and phase. Numeric identities are not authentication. Atomic transitions, no liveness or implementation refinement.
function suite(){
 const cap=2,mbcap=1,max=3,ops=[["stop",0,0,0,0,0],["stop",0,1,0,0,0]];
 for(let i=0;i<2;i++)for(let a=0;a<2;a++){ops.push(["alloc",i,a,0,0,0]);for(let g=1;g<=max;g++)for(let k=1;k<=3;k++)for(let issuer=0;issuer<2;issuer++)for(const op of ["send","receive","cancel","free"])ops.push([op,i,a,g,k,issuer]);}
 function explore(mut=""){
  const start={open:[true,true],slots:[[0,0,0],[0,0,0]],charges:[0,0],mail:[0,0]},key=JSON.stringify,q=[start],seen=new Set([key(start)]);let edges=0,accepted=0,denied=0,wrongKind=0,wrongIssuer=0;
  for(let j=0;j<q.length;j++)for(const [op,i,a,g,k,issuer] of ops){
   const s=q[j],t={open:s.open.slice(),slots:s.slots.map(v=>v.slice()),charges:s.charges.slice(),mail:s.mail.slice()};
   const [gen,phase,owner]=s.slots[i],v=t.slots[i],dst=1-owner;let ok=false;
   const receiptOp=op!=="alloc"&&op!=="stop";
   if(receiptOp&&phase&&k!==phase)wrongKind++;
   if(receiptOp&&phase&&issuer!==owner)wrongIssuer++;
   const auth=(gen===g||mut==="stale")&&(k===phase||mut==="wrong-kind")&&(issuer===owner||mut==="wrong-issuer");
   if(op==="alloc"&&s.open[a]&&!phase&&gen<max&&s.charges[a]<cap&&s.charges[0]+s.charges[1]<3){v[0]++;v[1]=1;v[2]=a;t.charges[a]++;ok=true;}
   if(op==="send"&&auth&&phase===1&&a===owner&&s.open[a]&&s.open[dst]&&gen<max&&s.mail[dst]<mbcap){v[0]++;v[1]=2;t.mail[dst]++;ok=true;}
   if(op==="receive"&&auth&&phase===2&&a===dst&&s.open[a]&&s.charges[a]<cap){v[1]=1;v[2]=a;t.mail[a]--;t.charges[owner]--;t.charges[a]++;ok=true;}
   if(op==="cancel"&&auth&&phase===2&&a===owner){v[1]=s.open[a]?1:3;t.mail[dst]--;ok=true;}
   if(op==="free"&&auth&&(phase===1||phase===3)&&a===owner){v[1]=0;v[2]=0;t.charges[a]--;ok=true;}
   if(op==="stop"&&s.open[a]){t.open[a]=false;for(const x of t.slots){if(x[1]===1&&x[2]===a)x[1]=3;else if(x[1]===2&&(x[2]===a||1-x[2]===a)){t.mail[1-x[2]]--;x[1]=t.open[x[2]]?1:3;}}ok=true;}
   edges++;ok?accepted++:denied++;
   const c=[0,0],m=[0,0];for(const [,p,o] of t.slots){if(p)c[o]++;if(p===2)m[1-o]++;}
   const bad=ok&&receiptOp&&(gen!==g||k!==phase||issuer!==owner)?"receipt mismatch":c.some((n,a)=>n!==t.charges[a]||n>cap)||c[0]+c[1]>3?"charge":m.some((n,a)=>n!==t.mail[a]||n>mbcap)?"mailbox":t.slots.some(([,p,o])=>(p===1&&!t.open[o])||(p===2&&(!t.open[o]||!t.open[1-o])))?"closed endpoint":!ok&&key(t)!==key(s)?"denial mutation":null;
   if(bad)return {bad,op:[op,i,a,g,k,issuer],edges};
   const k2=key(t);if(!seen.has(k2)){seen.add(k2);q.push(t);}
  }
  return {states:seen.size,edges,accepted,denied,wrongKind,wrongIssuer};
 }
 const baseline=explore(),mutations=["stale","wrong-kind","wrong-issuer"].map(m=>({m,...explore(m)}));
 if(baseline.bad||mutations.some(m=>!m.bad))throw Error(JSON.stringify({baseline,mutations}));
 return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
