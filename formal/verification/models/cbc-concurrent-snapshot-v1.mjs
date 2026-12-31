// MODEL_ONLY: three clients, two pools, read/atomic-commit interleavings.
// No real locks, version wrap, physical backing or compiler refinement.
function verify() {
  const demands=[[1,0],[0,1],[1,1],[2,1]], schedules=[];
  function enumerate(prefix,steps) {
    if(prefix.length===6){schedules.push(prefix);return;}
    for(let i=0;i<3;i++)if(steps[i]<2){
      const next=steps.slice();next[i]++;
      enumerate([...prefix,2*i+steps[i]],next);
    }
  }
  enumerate([],[0,0,0]);
  const sum=(mask,q)=>[0,1].map(p=>q.reduce((v,x,i)=>v+((mask&(1<<i))?x[p]:0),0));
  const fits=(u,c)=>u.every((v,p)=>v>=0&&v<=c[p]);
  const eq=(a,b)=>a.every((x,i)=>x===b[i]);
  function run(mutant="") {
    let configurations=0,histories=0,admitted=0,stale=0,capacity=0;
    for(let c0=1;c0<=3;c0++)for(let c1=1;c1<=3;c1++)
    for(const x of demands)for(const y of demands)for(const z of demands)
    for(let initial=0;initial<8;initial++){
      const cap=[c0,c1],q=[x,y,z];
      if(!fits(sum(initial,q),cap))continue;
      configurations++;
      for(const order of schedules){
        let mask=initial,used=sum(initial,q),version=0,refMask=initial,refVersion=0;
        const snaps=[],refSnaps=[];
        for(const action of order){
          const i=action>>1;
          if(!(action&1)){
            snaps[i]={mask,used:used.slice(),version};refSnaps[i]=refVersion;
          }else{
            const s=snaps[i],before=used.slice(),bm=mask,bv=version;
            const target=s.mask^(1<<i),delta=(target&(1<<i))?1:-1;
            const proposed=s.used.map((v,p)=>v+delta*q[i][p]),staleNow=s.version!==version;
            const ok=(!staleNow||mutant==="ignore_version"||mutant==="stale_delta")&&fits(proposed,cap);
            if(ok){
              if(mutant==="stale_delta"){mask^=1<<i;used=used.map((v,p)=>v+delta*q[i][p]);}
              else{mask=target;used=proposed;}
              version++;admitted++;
            }else{
              if(staleNow)stale++;else capacity++;
              if(mutant==="mutate_denial")used[0]++;
              if(mask!==bm||version!==bv||!eq(used,before))throw Error("denial mutated state");
            }
            const candidate=refMask^(1<<i),refOK=refSnaps[i]===refVersion&&fits(sum(candidate,q),cap);
            if(refOK){refMask=candidate;refVersion++;}
            if(ok!==refOK||mask!==refMask||version!==refVersion||!eq(used,sum(refMask,q)))throw Error("serial reference mismatch");
          }
          if(!fits(used,cap)||!eq(used,sum(mask,q)))throw Error("capacity or conservation violation");
        }
        histories++;
      }
    }
    if(admitted+stale+capacity!==3*histories)throw Error("decision census mismatch");
    return {configurations,schedules:schedules.length,histories,events:6*histories,commits:3*histories,admitted,stale,capacity};
  }
  const baseline=run(),detected=[];
  for(const m of ["ignore_version","stale_delta","mutate_denial"]){
    let error=null;try{run(m);}catch(e){error=e.message;}
    if(!error)throw Error("surviving mutant "+m);
    detected.push({mutant:m,error});
  }
  return {baseline,detected};
}
console.log(JSON.stringify(verify()));
