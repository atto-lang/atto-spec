// MODEL_ONLY: bounded abstract simulation protocol. Run: node simulation-step-barrier-v1.mjs
// No production runtime, numerical solver, transport, liveness or refinement claim.
function campaign() {
  // Finite, atomic coordinator abstraction. No transport or numerical proof.
  const initial={t:0,a:0,b:0,epoch:0,dt:0,votes:0,failed:false};
  const key=s=>JSON.stringify(s);
  const ops=[{kind:"propose",dt:1},{kind:"propose",dt:2},{kind:"commit"},{kind:"rollback"},{kind:"fail"}];
  for(let id=0;id<2;id++)for(let epoch=1;epoch<=3;epoch++)for(const kind of ["accept","reject"])ops.push({kind,id,epoch});
  function step(s,o,m=""){
    const n={...s};
    if(s.failed)return null;
    if(o.kind==="propose"){
      if(s.dt||s.epoch===3||s.t+o.dt>4)return null;
      n.epoch+=m==="reuse-epoch"?0:1;n.dt=o.dt;n.votes=0;
    }else if(o.kind==="fail"){n.failed=true;n.dt=0;n.votes=0;}
    else{
      if(!s.dt)return null;
      if(o.kind==="accept"||o.kind==="reject"){
        if((o.epoch!==s.epoch&&m!=="stale-vote")||(s.votes&(1<<o.id)))return null;
        if(o.kind==="accept")n.votes|=1<<o.id;
        else{n.dt=0;n.votes=0;}
      }else if(o.kind==="rollback"){
        n.dt=0;n.votes=0;if(m==="rollback-write")n.a+=s.dt;
      }else if(o.kind==="commit"){
        if(s.votes!==3&&m!=="missing-vote")return null;
        n.t+=s.dt;n.a=n.t;if(m!=="partial-commit")n.b=n.t;n.dt=0;n.votes=0;
      }else return null;
    }return n;
  }
  function violation(s,o,n){
    if(n.a!==n.t||n.b!==n.t)return "atomic-committed-clock";
    if(n.t<s.t||n.t>4)return "monotone-bounded-clock";
    if(o.kind==="commit"&&(!s.dt||s.votes!==3||n.t!==s.t+s.dt))return "commit-barrier";
    if(o.kind!=="commit"&&n.t!==s.t)return "noncommit-preservation";
    if(o.kind==="propose"&&n.epoch!==s.epoch+1)return "fresh-epoch";
    if(o.kind!=="propose"&&n.epoch!==s.epoch)return "stable-epoch";
    if(["accept","reject"].includes(o.kind)&&o.epoch!==s.epoch)return "correlated-vote";
    if(!n.dt&&n.votes)return "no-orphan-votes";
    return null;
  }
  const states=[{s:initial,path:[]}],seen=new Set([key(initial)]);
  let allowed=0,denied=0;const witnesses={};
  const mutants=["reuse-epoch","stale-vote","missing-vote","rollback-write","partial-commit"];
  for(let i=0;i<states.length;i++){
    const {s,path}=states[i];
    for(const o of ops){
      const n=step(s,o);
      if(n){allowed++;const f=violation(s,o,n);if(f)throw Error(f);const k=key(n);if(!seen.has(k)){seen.add(k);states.push({s:n,path:[...path,o]})}}
      else denied++;
      for(const m of mutants){
        if(witnesses[m])continue;const v=step(s,o,m);if(!v)continue;
        const f=violation(s,o,v);if(f)witnesses[m]={property:f,trace:[...path,o]};
      }
    }
  }
  if(mutants.some(m=>!witnesses[m]))throw Error("undetected mutant");
  return {scope:"MODEL_ONLY; two participants, three proposals, committed time <=4, atomic coordinator",states:seen.size,allowed,denied,witnesses};
}
console.log(JSON.stringify(campaign(), null, 2));
