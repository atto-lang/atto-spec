// MODEL_ONLY: three slots, payload cap four units, one pin per slot, atomic transitions; no concurrent runtime refinement claim.
function suite(){
 const actions=[]; for(let i=0;i<3;i++){for(let n=1;n<=3;n++){actions.push(["alloc",i,n],["rollback-fail",i,n],["rollback-ok",i,n]);} for(const k of ["pin","destroy","unpin","retry"])actions.push([k,i,0]);}actions.push(["stop",0,0]);
 const key=JSON.stringify;
 function explore(mut=""){
  const start={open:true,used:0,s:Array.from({length:3},()=>[0,0,0])},q=[start],seen=new Set([key(start)]);let edges=0,okCount=0,denied=0;
  for(let j=0;j<q.length;j++)for(const [op,i,n] of actions){
   const x=q[j],t={open:x.open,used:x.used,s:x.s.map(v=>v.slice())};const [size,phase,pin]=x.s[i],v=t.s[i];let ok=false;
   function settle(z){if(z[1]===2&&!z[2]){if(mut!=="lose-debit")t.used-=z[0];z.fill(0);}}
   if(["alloc","rollback-fail","rollback-ok"].includes(op)&&x.open&&!phase&&n<=4-x.used){ok=true;if(op!=="rollback-ok"){v[0]=n;v[1]=op==="alloc"?1:2;if(!(op==="rollback-fail"&&mut==="lose-orphan"))t.used+=n;if(op==="rollback-fail"){t.open=false;for(const z of t.s)if(z[1])z[1]=2;}}}
   if(op==="pin"&&x.open&&phase===1&&!pin){v[2]=1;ok=true;}
   if(op==="destroy"&&x.open&&phase===1){v[1]=2;if(mut==="early-debit"&&pin)t.used-=size;settle(v);ok=true;}
   if(op==="unpin"&&pin){v[2]=0;settle(v);ok=true;}
   if(op==="retry"&&phase===2&&!pin){settle(v);ok=true;}
   if(op==="stop"){t.open=false;for(const z of t.s){if(z[1])z[1]=2;settle(z);}ok=true;}
   edges++;ok?okCount++:denied++;
   const census=t.s.reduce((sum,z)=>sum+z[0],0);
   const bad=t.used!==census?"ledger mismatch":t.used<0||t.used>4?"budget":!ok&&key(t)!==key(x)?"denial mutation":null;
   if(bad)return {bad,op:[op,i,n],edges};
   const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
  }
  return {states:seen.size,edges,ok:okCount,denied};
 }
 const baseline=explore();if(baseline.bad)throw Error(JSON.stringify(baseline));const mutations=["lose-debit","lose-orphan","early-debit"].map(m=>({m,...explore(m)}));if(mutations.some(m=>!m.bad))throw Error("mutation survived");return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
