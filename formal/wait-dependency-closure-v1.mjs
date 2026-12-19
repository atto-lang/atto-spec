// Finite, monotone AND/OR dependency abstraction; not runtime liveness.
// Each participant completes once, when every dependency of at least one
// alternative has completed. An empty alternative is an independent escape.
// No alternatives means no modeled transition (not proof of a real deadlock).
function verify(){
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
  function closure(graph,mut="none"){
    let done=0,rounds=0;
    for(;;){
      let next=done;
      for(let i=0;i<graph.length;i++){
        if(done&(1<<i))continue;
        const alternatives=graph[i];
        const enabled=mut==="all" ? alternatives.length>0&&alternatives.every(x=>(x&done)===x)
          : mut==="drop" ? alternatives.length>0
          : alternatives.some(x=>(x&done)===x);
        if(enabled)next|=1<<i;
      }
      if(next===done)return {done,rounds};
      assert((next&done)===done,"nonmonotone");
      done=next;rounds++;
      assert(rounds<=graph.length,"fixed-point bound");
    }
  }
  // Independent scheduler oracle enumerates all legal single completions.
  function oracle(graph){
    const seen=new Set([0]),queue=[0];let union=0;
    for(let k=0;k<queue.length;k++){
      const state=queue[k];union|=state;
      for(let i=0;i<graph.length;i++){
        if(state&(1<<i))continue;
        if(!graph[i].some(prereqs=>Array.from({length:graph.length},(_,j)=>j)
          .every(j=>!(prereqs&(1<<j))||!!(state&(1<<j)))))continue;
        const next=state|(1<<i);
        if(!seen.has(next)){seen.add(next);queue.push(next);}
      }
    }
    assert(seen.has(union),"monotone completions must compose");
    return union;
  }
  const options=[[]];
  for(let a=0;a<8;a++){options.push([a]);for(let b=a+1;b<8;b++)options.push([a,b]);}
  let graphs=0,closed=0,unresolved=0;
  const mutants={all:0,drop:0};
  for(const a of options)for(const b of options)for(const c of options){
    const graph=[a,b,c],r=closure(graph),expected=oracle(graph);
    assert(r.done===expected,"fixed-point differential");
    // At the least fixed point, every alternative of every remaining
    // participant contains an unresolved prerequisite (or no alternatives).
    for(let i=0;i<3;i++)if(!(r.done&(1<<i)))
      assert(graph[i].every(x=>(x&~r.done)!==0),"unsound blocked remainder");
    graphs++;if(r.done===7)closed++;else unresolved++;
    for(const m of Object.keys(mutants))if(closure(graph,m).done!==expected)mutants[m]++;
  }
  const scenarios={
    serialSelf:closure([[1]]).done,
    independentEscape:closure([[1,0]]).done,
    allWaitBlocked:closure([[6],[0],[]]).done,
    anyWaitEscape:closure([[2,4],[0],[]]).done,
    cyclicMailboxCredits:closure([[2],[4],[1]]).done
  };
  assert(scenarios.serialSelf===0&&scenarios.independentEscape===1&&scenarios.allWaitBlocked===2
    &&scenarios.anyWaitEscape===3&&scenarios.cyclicMailboxCredits===0,"scenario controls");
  assert(mutants.all>0&&mutants.drop>0,"mutation survived");
  return {scope:"MONOTONE_POSSIBLE_COMPLETION_ONLY",graphs,closed,unresolved,mutants,scenarios};
}
console.log(JSON.stringify(verify()));
