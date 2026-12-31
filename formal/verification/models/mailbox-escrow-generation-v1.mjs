// MODEL_ONLY: two actors, two unit allocations, three generations, one message per mailbox. Atomic abstract ownership and charge transitions, no physical transport or liveness claim.
function suite(){
 const caps=[2,2],pc=3,mbcap=1,ops=[["stop",0,0,0],["stop",0,1,0]];
 for(let i=0;i<2;i++)for(let a=0;a<2;a++){ops.push(["alloc",i,a,0]);for(let g=1;g<=3;g++)for(const k of ["send","receive","cancel","free"])ops.push([k,i,a,g]);}
 // slot [generation, phase (0 empty,1 owned,2 escrow,3 retiring), charged actor]
 function explore(mut=""){
  const initial={open:[true,true],slots:[[0,0,0],[0,0,0]],charge:[0,0],mail:[0,0]},key=JSON.stringify,q=[initial],seen=new Set([key(initial)]);let edges=0,accepted=0,denied=0;
  for(let j=0;j<q.length;j++)for(const [op,i,a,g] of ops){
   const s=q[j],t={open:s.open.slice(),slots:s.slots.map(v=>v.slice()),charge:s.charge.slice(),mail:s.mail.slice()};
   const [gen,phase,owner]=s.slots[i],v=t.slots[i],dst=1-owner;let ok=false;
   const auth=gen===g||mut==="stale";
   if(op==="alloc"&&s.open[a]&&phase===0&&gen<3&&s.charge[a]<caps[a]&&s.charge[0]+s.charge[1]<pc){v[0]++;v[1]=1;v[2]=a;t.charge[a]++;ok=true;}
   if(op==="send"&&auth&&phase===1&&owner===a&&s.open[a]&&s.open[dst]&&gen<3&&(s.mail[dst]<mbcap||mut==="mail-cap")){v[0]++;v[1]=2;t.mail[dst]++;if(mut==="uncharged-escrow")t.charge[a]--;ok=true;}
   if(op==="receive"&&auth&&phase===2&&a===dst&&(s.open[a]||mut==="closed-receive")&&s.charge[a]<caps[a]){v[1]=1;v[2]=a;t.mail[a]--;t.charge[owner]--;if(mut!=="missing-credit")t.charge[a]++;ok=true;}
   if(op==="cancel"&&auth&&phase===2&&a===owner){v[1]=s.open[a]?1:3;t.mail[dst]--;ok=true;}
   if(op==="free"&&auth&&(phase===1||phase===3)&&owner===a){v[1]=0;v[2]=0;t.charge[a]--;ok=true;}
   if(op==="stop"&&s.open[a]){t.open[a]=false;for(const x of t.slots){if(x[1]===1&&x[2]===a)x[1]=3;else if(x[1]===2&&(x[2]===a||1-x[2]===a)){if(mut==="closed-receive"&&x[2]!==a)continue;t.mail[1-x[2]]--;x[1]=t.open[x[2]]?1:3;}}ok=true;}
   edges++;ok?accepted++:denied++;
   const c=[0,0],m=[0,0];for(const [,p,o] of t.slots){if(p)c[o]++;if(p===2)m[1-o]++;}
   const bad=ok&&op!=="alloc"&&op!=="stop"&&g!==gen?"stale authority":c.some((x,a)=>x!==t.charge[a]||x>caps[a])||c[0]+c[1]>pc?"charge":m.some((x,a)=>x!==t.mail[a]||x>mbcap)?"mailbox":t.slots.some(([,p,o])=>(p===1&&!t.open[o])||(p===2&&(!t.open[o]||!t.open[1-o])))?"closed endpoint":!ok&&key(t)!==key(s)?"denial mutation":null;
   if(bad)return {bad,op:[op,i,a,g],edges};
   const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
  }
  return {states:seen.size,edges,accepted,denied};
 }
 const baseline=explore(),mutations=["stale","mail-cap","uncharged-escrow","missing-credit","closed-receive"].map(m=>({m,...explore(m)}));if(baseline.bad||mutations.some(x=>!x.bad))throw Error(JSON.stringify({baseline,mutations}));return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
