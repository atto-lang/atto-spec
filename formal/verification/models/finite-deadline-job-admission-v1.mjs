// MODEL_ONLY: finite job feasibility, no WCET, overhead, blocking, jitter, actor or compiler refinement.
function verifyFiniteDeadlineJobs() {
  const require = (ok, msg) => { if (!ok) throw Error(msg); };
  const H = 5;
  const jobs = [];
  for (let r = 0; r < H; r++)
    for (let d = r + 1; d <= H; d++)
      for (let c = 1; c <= d-r; c++) jobs.push({r,d,c});
  // A finite, independent, preemptible job set on one ideal processor.
  // Each job has a release, absolute deadline and integral service demand.
  function schedule(js, policy) {
    const left=js.map(j=>j.c), trace=[];
    for(let t=0;t<=H;t++){
      if(js.some((j,i)=>left[i]>0 && j.d<=t)) return {ok:false,trace};
      if(t===H) return {ok:left.every(n=>n===0),trace};
      const ready=js.map((_,i)=>i).filter(i=>js[i].r<=t&&left[i]>0);
      ready.sort((a,b)=>policy==="EDF"?js[a].d-js[b].d||a-b:js[a].r-js[b].r||a-b);
      const i=ready[0]??-1;
      trace.push(i);
      if(i!==-1)left[i]--;
    }
    throw Error("unreachable");
  }
  // Independent exhaustive feasibility oracle: allow every ready choice
  // and idle, memoize by time and residual service, reject expired jobs.
  function feasible(js){
    const memo=new Map();
    function visit(t,left){
      if(js.some((j,i)=>left[i]>0&&j.d<=t))return false;
      if(left.every(n=>n===0))return true;
      if(t===H)return false;
      const key=[t,...left].join(",");
      if(memo.has(key))return memo.get(key);
      let yes=visit(t+1,left);
      for(let i=0;!yes&&i<js.length;i++){
        if(left[i]===0||js[i].r>t)continue;
        const next=left.slice();next[i]--;
        yes=visit(t+1,next);
      }
      memo.set(key,yes);return yes;
    }
    return visit(0,js.map(j=>j.c));
  }
  // Independent interval demand bound. Every job whose entire eligibility
  // window lies within [a,b) must fit there.
  function demand(js){
    for(let a=0;a<H;a++)for(let b=a+1;b<=H;b++){
      const cost=js.reduce((sum,j)=>sum+(j.r>=a&&j.d<=b?j.c:0),0);
      if(cost>b-a)return false;
    }
    return true;
  }
  function checkTrace(js,trace){
    const served=js.map(()=>0);
    if(trace.length!==H)return false;
    for(let t=0;t<H;t++){
      const i=trace[t];
      if(i===-1)continue;
      if(!Number.isInteger(i)||i<0||i>=js.length||t<js[i].r||t>=js[i].d||served[i]>=js[i].c)return false;
      served[i]++;
    }
    return served.every((n,i)=>n===js[i].c);
  }
  let cases=0, accepted=0, rejected=0, fifoMiss=0, replayControls=0;
  function check(js){
    const edf=schedule(js,"EDF"), oracle=feasible(js), bound=demand(js);
    require(edf.ok===oracle && oracle===bound,"feasibility mismatch "+JSON.stringify(js));
    require(JSON.stringify(edf)===JSON.stringify(schedule(js,"EDF")),"nondeterministic");
    cases++;
    if(edf.ok){
      accepted++;
      require(checkTrace(js,edf.trace),"invalid successful trace");
      if(!schedule(js,"FIFO").ok)fifoMiss++;
      const bad=edf.trace.slice(); const at=bad.findIndex(i=>i>=0);
      bad[at]=-1; require(!checkTrace(js,bad),"dropped service accepted"); replayControls++;
    }else rejected++;
  }
  for(const a of jobs)for(const b of jobs)for(const c of jobs)check([a,b,c]);
  require(fifoMiss>0&&accepted>0&&rejected>0,"vacuous controls");
  require(cases===35**3,"case count");
  return {scope:"BOUNDED_FINITE_PREEMPTIVE_SINGLE_CORE_MODEL_ONLY",horizon:H,jobShapes:jobs.length,cases,accepted,rejected,fifoMiss,replayControls};
}
console.log(JSON.stringify(verifyFiniteDeadlineJobs()));
