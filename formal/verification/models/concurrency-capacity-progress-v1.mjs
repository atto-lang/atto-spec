// MODEL_ONLY: bounded atomic bundle acquisition and settlement. Not a runtime proof.
// No failures, external dependencies, partial acquisition, dynamic resources or scheduler stutter.
function explore(model, ordered) {
  const n=model.deps.length, initial=Array(n).fill(0), seen=new Map(), stuck=[];
  // 0 = unstarted, 1 = holding full bundle, 2 = settled/released.
  const key=s=>s.join('');
  seen.set(key(initial),initial);
  let transitions=0;
  for(const s of seen.values()){
    const used=model.capacity.map((_,r)=>s.reduce((a,phase,i)=>a+(phase===1?model.need[i][r]:0),0));
    if(used.some((x,r)=>x>model.capacity[r]))throw Error('capacity invariant');
    const depsDone=i=>model.deps[i].every(j=>s[j]===2);
    const next=[];
    for(let i=0;i<n;i++){
      if(s[i]===0&&(!ordered||depsDone(i))&&used.every((v,r)=>v+model.need[i][r]<=model.capacity[r])){
        const t=s.slice();t[i]=1;next.push(t);
      }else if(s[i]===1&&depsDone(i)){const t=s.slice();t[i]=2;next.push(t);}
    }
    if(!next.length&&s.some(x=>x!==2))stuck.push(key(s));
    for(const t of next){
      if(t.reduce((a,x)=>a+x,0)!==1+s.reduce((a,x)=>a+x,0))throw Error('strict phase progress');
      transitions++;
      if(!seen.has(key(t)))seen.set(key(t),t);
    }
  }
  return {reachable:[...seen.keys()].sort(),stuck:stuck.sort(),transitions};
}

function traceOracle(model, ordered){
  // Independent prefix oracle: enumerate legal acquisition/settlement event histories,
  // calculating occupancy from event history, rather than traversing state-graph edges.
  const n=model.deps.length, states=new Set(), nonterminalWithExtension=new Set();
  const walk=events=>{
    const acquire=Array(n).fill(-1),settle=Array(n).fill(-1);
    events.forEach((e,k)=>{(e<n?acquire:settle)[e%n]=k;});
    const state=acquire.map((a,i)=>settle[i]>=0?2:a>=0?1:0).join('');
    states.add(state);
    for(let e=0;e<2*n;e++){
      const i=e%n, depsReady=model.deps[i].every(d=>settle[d]>=0);
      if(e<n){
        if(acquire[i]>=0||ordered&&!depsReady)continue;
        const fits=model.capacity.every((cap,r)=>{
          let reserved=model.need[i][r];
          for(let k=0;k<n;k++)if(acquire[k]>=0&&settle[k]<0)reserved+=model.need[k][r];
          return reserved<=cap;
        });
        if(!fits)continue;
      }else if(acquire[i]<0||settle[i]>=0||!depsReady)continue;
      nonterminalWithExtension.add(state);
      walk([...events,e]);
    }
  };
  walk([]);
  return {reachable:[...states].sort(),stuck:[...states].filter(s=>s!=='2'.repeat(n)&&!nonterminalWithExtension.has(s)).sort()};
}

function qualify(){
  const eq=(a,b,msg)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
  const need=[[1,0],[0,1],[1,1]];
  const depOptions=i=>Array.from({length:4},(_,m)=>[0,1,2].filter(j=>j!==i).filter((_,k)=>m&(1<<k)));
  let models=0, comparisons=0, acyclic=0, states=0, transitions=0, unorderedTraps=0;
  for(const a of need)for(const b of need)for(const c of need)
  for(const d0 of depOptions(0))for(const d1 of depOptions(1))for(const d2 of depOptions(2))
  for(const r0 of [1,2])for(const r1 of [1,2]){
    const m={need:[a,b,c],deps:[d0,d1,d2],capacity:[r0,r1]};
    // Topological elimination is an independent check of the DAG precondition.
    const completed=new Set();
    for(let k=0;k<3;k++)for(let i=0;i<3;i++)if(m.deps[i].every(j=>completed.has(j)))completed.add(i);
    const dag=completed.size===3;
    models++;if(dag)acyclic++;
    for(const order of [false,true]){
      const x=explore(m,order), y=traceOracle(m,order);
      eq(x.reachable,y.reachable,'reachable histories');
      eq(x.stuck,y.stuck,'deadlock terminals');
      comparisons++;states+=x.reachable.length;transitions+=x.transitions;
      if(order&&dag)eq(x.stuck,[],'DAG prerequisites settled before atomic acquisition');
      if(!order&&dag&&x.stuck.length)unorderedTraps++;
    }
  }
  const witness={need:[[1],[1]],deps:[[1],[]],capacity:[1]};
  eq(explore(witness,false).stuck,['10'],'hold while waiting blocks independent producer');
  eq(explore(witness,true).stuck,[],'release/settle-before-acquire profile');
  const impossible={need:[[2]],deps:[[]],capacity:[1]};
  eq(explore(impossible,true).stuck,['0'],'capacity feasibility assumption required');
  return {models,comparisons,acyclic,states,transitions,unorderedTraps,directed:3};
}

console.log(JSON.stringify({scope:'MODEL_ONLY',...qualify()}));
