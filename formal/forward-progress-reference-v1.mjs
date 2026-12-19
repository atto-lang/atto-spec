// Reproduce with: node formal/forward-progress-reference-v1.mjs
function verifyForwardProgress() {
  // Source-free finite-state reference. No compiler/runtime/fairness claim.
  const assert = (ok, msg) => { if (!ok) throw Error(msg); };
  function explore(initial, next, terminal, cap=200000) {
    const key = JSON.stringify, states=[initial], ids=new Map([[key(initial),0]]), edges=[], parents=[null];
    for(let i=0;i<states.length;i++){
      const out=[];
      for(const [label,s] of next(states[i])){
        const k=key(s);
        if(!ids.has(k)){assert(states.length<cap,"INCONCLUSIVE state cap");ids.set(k,states.length);states.push(s);parents.push([i,label]);}
        out.push([ids.get(k),label]);
      }
      edges.push(out);
      assert(!terminal(states[i])||out.length===0,"terminal has outgoing transition");
    }
    function prefix(id){const p=[];while(parents[id]){const [from,label]=parents[id];p.push(label);id=from;}return p.reverse();}
    const sinks=states.flatMap((s,i)=>!terminal(s)&&edges[i].length===0?[i]:[]);
    // Iterative DFS across every reachable nonterminal state. A cycle with an
    // escape still witnesses possible nonsettlement absent a fairness premise.
    const color=new Uint8Array(states.length), active=new Map();let cycle=null;
    for(let root=0;root<states.length&&!cycle;root++){
      if(color[root]||terminal(states[root]))continue;
      const stack=[[root,0,null]]; color[root]=1;active.set(root,0);
      while(stack.length&&!cycle){
        const f=stack.at(-1),i=f[0];
        if(f[1]===edges[i].length){color[i]=2;active.delete(i);stack.pop();continue;}
        const [j,label]=edges[i][f[1]++];
        if(terminal(states[j]))continue;
        if(color[j]===1){const start=active.get(j);cycle={prefix:prefix(j),loop:[...stack.slice(start+1).map(x=>x[2]),label]};break;}
        if(color[j]===0){color[j]=1;active.set(j,stack.length);stack.push([j,0,label]);}
      }
    }
    return {states:states.length,edges:edges.reduce((n,e)=>n+e.length,0),deadlocks:sinks.length,deadlockWitness:sinks.length?prefix(sinks[0]):null,cycle,success:states.filter(s=>terminal(s)&&(Array.isArray(s)?s.every(x=>x.phase==="done"):s==="success")).length};
  }
  function locks(orders,budget,mutant=false) {
    const terminal=s=>s.every(x=>x.phase==="done"||x.phase==="failed");
    const initial=orders.map(()=>({phase:"ready",held:0,left:budget??0}));
    function next(s){
      const out=[];
      const held=(i,l)=>s.some((x,j)=>j!==i&&orders[j].slice(0,x.held).includes(l));
      for(let i=0;i<s.length;i++){
        const x=s[i],o=orders[i];if(x.phase==="done"||x.phase==="failed")continue;
        function emit(label,y){const t=s.slice();t[i]=y;out.push([`a${i}:${label}`,t]);}
        if(x.held===o.length)emit("commit",{...x,phase:"done",held:0});
        else if(!held(i,o[x.held]))emit(`acquire:${o[x.held]}`,{...x,phase:"holding",held:x.held+1});
        else if(x.held>0&&budget!==null){
          if(x.left===0&&!mutant)emit("exhaust",{...x,phase:"failed",held:0});
          else emit("retry",{...x,phase:"ready",held:0,left:mutant?budget:x.left-1});
        }
       }
      if(budget!==null&&!mutant){
        const rank=t=>t.reduce((sum,x,i)=>sum+((x.phase==="done"||x.phase==="failed")?0:x.left*(orders[i].length+2)+orders[i].length+1-x.held),0);
        for(const [label,t] of out)assert(rank(t)<rank(s),"nondecreasing global rank: "+label);
      }
      return out;
    }
    return explore(initial,next,terminal);
  }
  const models={
    opposite:locks([[0,1],[1,0]],null),
    ordered:locks([[0,1],[0,1]],null),
    threeCycle:locks([[0,1],[1,2],[2,0]],null),
    threeOrdered:locks([[0,1],[1,2],[0,2]],null),
    boundedRetry:locks([[0,1],[1,0]],2),
    resetBudget:locks([[0,1],[1,0]],2,true),
    boundedThree:locks([[0,1],[1,2],[2,0]],2),
    resetThree:locks([[0,1],[1,2],[2,0]],2,true)
  };
  assert(models.opposite.deadlocks>0,"opposite lock order missed");
  assert(models.threeCycle.deadlocks>0,"three actor cycle missed");
  for(const name of ["ordered","threeOrdered","boundedRetry","boundedThree"]){
    const m=models[name];assert(m.deadlocks===0&&!m.cycle&&m.success>0,`${name} did not settle or no success control`);
  }
  assert(models.resetBudget.cycle&&models.resetThree.cycle,"budget reset mutation survived");
  // Actor model: serial receive holds a logical permit during await; a
  // separately eligible handler can run even when that permit is occupied.
  function actor(independentHandler,timeout){
    return explore("start",s=>{
      if(s==="start")return [["await_reply","waiting"]];
      if(s==="waiting")return [...(independentHandler?[["eligible_handler","reply"]]:[]),...(timeout?[["deadline","failure"]]:[])];
      if(s==="reply")return [["resume","success"]];
      return [];
    },s=>s==="success"||s==="failure");
  }
  models.serialCycle=actor(false,false);
  models.serialEscape=actor(true,false);
  models.serialTimeout=actor(false,true);
  assert(models.serialCycle.deadlocks===1,"logical receive cycle missed");
  assert(models.serialEscape.deadlocks===0&&!models.serialEscape.cycle&&models.serialEscape.success===1,"eligible escape missed");
  assert(models.serialTimeout.deadlocks===0&&!models.serialTimeout.cycle&&models.serialTimeout.success===0,"typed timeout escape missed");
  // Ranking proof for retry model: each acquire or settlement decreases the
  // phase component; each retry consumes one budget and may reset phase.
  // Validate the local symbolic inequality over a finite stress domain;
  // the general arithmetic lemma is stated separately, not solver-claimed.
  let rankChecks=0;
  for(let maxLocks=1;maxLocks<=8;maxLocks++)for(let b=0;b<=32;b++)for(let held=0;held<=maxLocks;held++){
    const rank=(left,h)=>left*(maxLocks+2)+maxLocks+1-h;
    const r=rank(b,held);
    assert(r>0,"nonterminal rank");
    if(held<maxLocks){assert(rank(b,held+1)<r,"acquire rank");rankChecks++;}
    if(b>0&&held>0&&held<maxLocks){assert(rank(b-1,0)<r,"retry rank");rankChecks++;}
    assert(0<r,"settle rank");rankChecks++;
  }
  return {evidence:"HOST_REFERENCE_ONLY_NOT_GUEST_EXECUTION",models,rankChecks,assumptions:["finite fixed actors and distinct lock identities","atomic acquisition/release","only modeled transitions, no scheduler stutter","timeouts model logical settlement, not physical retirement","no fairness or successful-completion guarantee for retry exhaustion"]};
}
console.log(JSON.stringify(verifyForwardProgress(), null, 2));
