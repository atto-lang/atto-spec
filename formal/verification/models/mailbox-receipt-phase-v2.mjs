// MODEL_ONLY: bounded receipt fields, not authenticated issuance or actual transport. Two actors, two slots, three generations.
function suite(){
 const ops=[["stop",0,0,0,0,0],["stop",0,1,0,0,0]];
 for(let i=0;i<2;i++)for(let a=0;a<2;a++){ops.push(["alloc",i,a,0,0,0]);for(let o=0;o<2;o++)for(let g=1;g<=3;g++)for(let k=1;k<=3;k++)for(const op of ["send","receive","cancel","free"])ops.push([op,i,a,o,g,k]);}
 // 1 owned, 2 escrow, 3 retiring. Receipt kind is separate from the slot phase.
 function run(mut=""){
  const initial={open:[true,true],s:[[0,0,0],[0,0,0]],c:[0,0],m:[0,0]},key=JSON.stringify,q=[initial],seen=new Set([key(initial)]);let edges=0,accepted=0,denied=0,wrongKind=0;
  for(let j=0;j<q.length;j++)for(const [op,i,a,o,g,k] of ops){
   const s=q[j],t={open:s.open.slice(),s:s.s.map(x=>x.slice()),c:s.c.slice(),m:s.m.slice()},[gen,p,owner]=s.s[i],v=t.s[i],dst=1-owner;
   const valid=p!==0&&gen===g&&owner===o&&p===k;
   const auth=p!==0&&(gen===g||mut==="ignore-generation")&&(owner===o||mut==="ignore-owner")&&(p===k||mut==="ignore-kind");let ok=false;
   if(op==="alloc"&&s.open[a]&&p===0&&gen<3&&s.c[a]<2&&s.c[0]+s.c[1]<3){v[0]++;v[1]=1;v[2]=a;t.c[a]++;ok=true;}
   if(op==="send"&&auth&&p===1&&a===owner&&s.open[a]&&s.open[dst]&&gen<3&&s.m[dst]<1){v[0]++;v[1]=2;t.m[dst]++;ok=true;}
   if(op==="receive"&&auth&&p===2&&a===dst&&s.open[a]&&s.c[a]<2){v[1]=1;v[2]=a;t.m[a]--;t.c[owner]--;t.c[a]++;ok=true;}
   if(op==="cancel"&&auth&&p===2&&a===owner){v[1]=s.open[a]?1:3;t.m[dst]--;ok=true;}
   if(op==="free"&&auth&&(p===1||p===3)&&a===owner){v[1]=0;v[2]=0;t.c[a]--;ok=true;}
   if(op==="stop"&&s.open[a]){t.open[a]=false;for(const x of t.s){if(x[1]===1&&x[2]===a)x[1]=3;else if(x[1]===2&&(x[2]===a||1-x[2]===a)){t.m[1-x[2]]--;x[1]=t.open[x[2]]?1:3;}}ok=true;}
   const checked=op!=="stop"&&op!=="alloc";if(checked&&p&&gen===g&&owner===o&&p!==k)wrongKind++;
   edges++;ok?accepted++:denied++;
   const c=[0,0],m=[0,0];for(const [,p,o] of t.s){if(p)c[o]++;if(p===2)m[1-o]++;}
   const bad=ok&&checked&&!valid?"receipt authority":c.some((x,a)=>x!==t.c[a]||x>2)||c[0]+c[1]>3?"charge":m.some((x,a)=>x!==t.m[a]||x>1)?"mail":t.s.some(([,p,o])=>p===1&&!t.open[o]||p===2&&(!t.open[o]||!t.open[1-o]))?"closed endpoint":!ok&&key(s)!==key(t)?"denial mutation":null;
   if(bad)return {bad,op:[op,i,a,o,g,k],before:s.s[i],edges};
   const k2=key(t);if(!seen.has(k2)){seen.add(k2);q.push(t);}
  }
  return {states:seen.size,edges,accepted,denied,wrongKind};
 }
 const baseline=run(),mutations=["ignore-kind","ignore-generation","ignore-owner"].map(m=>({m,...run(m)}));if(baseline.bad||mutations.some(x=>!x.bad)||!baseline.wrongKind)throw Error(JSON.stringify({baseline,mutations}));return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
