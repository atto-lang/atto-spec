// MODEL_ONLY: three-node use/def graph, entry reachability and read-before-write, reverse worklist vs forward path search.
function suite(){
 let cases=0,controls=0,reachableCases=0;
 for(let graph=0;graph<512;graph++){
  const succ=Array.from({length:3},(_,i)=>[0,1,2].filter(j=>graph&(1<<(3*i+j))));
  const roots=new Set([0]),todo=[0];for(let i=0;i<todo.length;i++)for(const j of succ[todo[i]])if(!roots.has(j)){roots.add(j);todo.push(j);}
  for(let use=0;use<8;use++)for(let def=0;def<8;def++){
   const pred=[[],[],[]];for(const i of roots)for(const j of succ[i])pred[j].push(i);
   const seen=new Set([...roots].filter(i=>use&(1<<i))),work=[...seen];let out=0;
   for(let i=0;i<work.length;i++)for(const p of pred[work[i]]){out|=1<<p;if(!seen.has(p)&&!(def&(1<<p))){seen.add(p);work.push(p);}}
   let expected=0;
   for(const root of roots){
    // Forward search begins after the root instruction; stop at kills,
    // but read-before-write observes a use even when both occur.
    const q=[...succ[root]],visited=new Set();
    for(let i=0;i<q.length;i++){const pc=q[i];if(visited.has(pc))continue;visited.add(pc);if(use&(1<<pc)){expected|=1<<root;break;}if(!(def&(1<<pc)))q.push(...succ[pc]);}
   }
   if(out!==expected)throw Error("oracle mismatch");
   for(let bit=0;bit<3;bit++){if((expected^(1<<bit))===out)throw Error("mutation survived");controls++;}
   cases++;if(roots.size<3)reachableCases++;
  }
 }
 return {cases,controls,unreachable_cases:reachableCases};
}
console.log(JSON.stringify(suite()));
