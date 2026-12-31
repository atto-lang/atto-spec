// MODEL_ONLY: atomic abstract retirement registry, two pool identities, one active obligation each.
// Seal closes admission in this abstraction; constructive drain assumes physical completion.
// No runtime refinement, shared-ledger pooling, quarantine recovery, or fairness proof.
function verify(mutant="correct"){
  // Two pools with one operation each; registration is an explicit ownership obligation.
  // 0 unregistered, 1 open/empty, 2 active, 3 cancellation pending,
  // 4 closed/empty, 5 closed/active, 6 closed/cancel pending, 7 released.
  const init=[0,0,0,0]; // registration sealed, actor retired, pool0, pool1
  const actions=["seal","retire",...Array.from({length:2},(_,i)=>["register","admit","cancel","settle","close","release"].map(a=>`${a}${i}`)).flat()];
  const key=s=>s.join(",");
  function step(s,e){
    const n=s.slice(), i=2+Number(e.slice(-1)), p=s[i], a=e.slice(0,-1);
    if(e==="seal"){if(s[0])return null;n[0]=1;}
    else if(e==="retire"){
      if(!s[0]||s[1])return null;
      const drained=mutant==="one_pool" ? s.slice(2).some(x=>x===7)&&s.slice(2).every(x=>![2,3,5,6].includes(x)) : s.slice(2).every(x=>x===0||x===7);
      if(!drained)return null;n[1]=1;
    }else if(a==="register"){
      if(p!==0||(s[0]&&mutant!=="late_registration"))return null;n[i]=1;
    }else if(a==="admit"){
      if(s[0]||p!==1)return null;n[i]=2;
    }else if(a==="cancel"){
      if(p!==2&&p!==5)return null;n[i]=mutant==="cancel_refund"?(p===2?1:4):p+1;
    }else if(a==="settle"){
      if(![2,3,5,6].includes(p))return null;n[i]=p<4?1:4;
    }else if(a==="close"){
      if(![1,2,3].includes(p))return null;n[i]=p+3;
    }else if(a==="release"){
      if(p!==4&&(mutant!=="release_active"||![5,6].includes(p)))return null;n[i]=7;
    }else throw Error("bad action");
    return n;
  }
  function check(s,t,e){
    const i=2+Number(e.slice(-1)), a=e.slice(0,-1), p=s[i];
    if(t[1]&&(!t[0]||!t.slice(2).every(x=>x===0||x===7)))throw Error("retired with unreleased pool");
    if(s[0]&&!t[0]||s[1]&&!t[1])throw Error("nonmonotonic fence");
    if(s[1]&&key(s)!==key(t))throw Error("retired state changed");
    if(a==="register"&&s[0])throw Error("late registration");
    if(a==="cancel"&&t[i]!==p+1)throw Error("cancellation refunded physical obligation");
    if(a==="release"&&p!==4)throw Error("physical release with live obligation");
    if(i===2||i===3){if(s[5-i]!==t[5-i])throw Error("peer pool changed");}
    for(let j=2;j<=3;j++)if(s[j]===7&&t[j]!==7)throw Error("released pool reopened");
  }
  let states=[init],paths=[[]],seen=new Set([key(init)]),accepted=0,denied=0,drains=0;
  for(let k=0;k<states.length;k++){
    let s=states[k];
    for(const e of actions){
      let t=step(s,e);if(!t){denied++;continue;}accepted++;
      try{check(s,t,e);}catch(err){return {witness:[...paths[k],e],reason:err.message};}
      let id=key(t);if(!seen.has(id)){seen.add(id);states.push(t);paths.push([...paths[k],e]);}
    }
    if(mutant==="correct"){
      let d=s;
      for(const e of ["seal","close0","close1","settle0","settle1","release0","release1","retire"]){let t=step(d,e);if(t){check(d,t,e);d=t;}}
      if(!d[1])throw Error("no constructive drain");drains++;
    }
  }
  return {states:states.length,accepted,denied,drains};
}
function run(){
  const baseline=verify(), expected={states:132,accepted:420,denied:1428,drains:132};
  for(const k of Object.keys(expected))if(baseline[k]!==expected[k])throw Error("census "+k);
  const mutants=Object.fromEntries(["one_pool","late_registration","cancel_refund","release_active"].map(m=>[m,verify(m)]));
  for(const [m,r] of Object.entries(mutants))if(!r.witness)throw Error("surviving mutation "+m);
  return {baseline,mutants};
}
console.log(JSON.stringify(run()));
