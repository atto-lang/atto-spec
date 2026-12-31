// MODEL_ONLY: one slot, two actors, two issuer identities/incarnations, three generations, atomic abstract transitions. Receipt tuples are adversarial inputs, not proof of unforgeable issuance or runtime refinement.
function suite(){
 const ops=[["alloc",0],["alloc",1],["stop",0],["stop",1],["restart",0]];
 for(const op of ["send","receive","cancel","release"])for(let caller=0;caller<2;caller++)for(let ce=1;ce<=2;ce++)for(let domain=0;domain<2;domain++)for(let epoch=1;epoch<=2;epoch++)for(let gen=1;gen<=3;gen++)for(let owner=0;owner<2;owner++)for(let phase=1;phase<=3;phase++)ops.push([op,caller,ce,domain,epoch,gen,owner,phase]);
 function explore(mut=""){
  const initial={d:0,e:1,g:0,p:0,o:0,open:[true,true]},key=JSON.stringify,q=[initial],seen=new Set([key(initial)]);let edges=0,accepted=0,denied=0,restart=0;
  for(let j=0;j<q.length;j++)for(const [op,a,ce,d,e,g,o,p] of ops){
   const s=q[j],t={...s,open:s.open.slice()};let ok=false;
   const receiptOp=op!=="alloc"&&op!=="stop"&&op!=="restart";
   const exact=d===s.d&&e===s.e&&g===s.g&&o===s.o&&p===s.p&&ce===s.e;
   const auth=(d===s.d||mut==="issuer")&&(e===s.e||mut==="epoch")&&(g===s.g||mut==="generation")&&o===s.o&&(p===s.p||mut==="phase")&&(ce===s.e||mut==="caller");
   if(op==="alloc"&&s.p===0&&s.open[a]&&s.g<3){t.g++;t.p=1;t.o=a;ok=true;}
   if(op==="send"&&auth&&s.p===1&&a===s.o&&s.open[0]&&s.open[1]&&s.g<3){t.g++;t.p=2;ok=true;}
   if(op==="receive"&&auth&&s.p===2&&a===1-s.o&&s.open[a]){t.p=1;t.o=a;ok=true;}
   if(op==="cancel"&&auth&&s.p===2&&a===s.o){t.p=1;ok=true;}
   if(op==="release"&&auth&&(s.p===1||s.p===3)&&a===s.o){t.p=0;t.o=0;ok=true;}
   if(op==="stop"){t.open[a]=false;if(s.p===2||s.p===1&&a===s.o)t.p=t.open[s.o]?1:3;ok=true;}
   if(op==="restart"&&s.p===0&&!s.open[0]&&!s.open[1]&&s.e===1){t.d=1;t.e=2;t.g=0;t.open=[true,true];ok=true;restart++;}
   edges++;ok?accepted++:denied++;
   const bad=ok&&receiptOp&&!exact?"receipt mismatch":!ok&&key(s)!==key(t)?"denial mutation":t.p===1&&!t.open[t.o]||t.p===2&&(!t.open[0]||!t.open[1])?"closed endpoint":null;
   if(bad)return {bad,op:[op,a,ce,d,e,g,o,p],edges};
   const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
  }
  return {states:seen.size,edges,accepted,denied,restart};
 }
 const baseline=explore(),mutations=["issuer","epoch","generation","phase","caller"].map(m=>({m,...explore(m)}));if(baseline.bad||!baseline.restart||mutations.some(m=>!m.bad))throw Error("verification failed");return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
