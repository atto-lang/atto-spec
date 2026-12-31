// MODEL_ONLY: three nodes, all directed graphs, boolean use seed, no compiler extraction/refinement.
function suite(){
 let cases=0,cycleGraphs=0;
 for(let graph=0;graph<512;graph++){
  const next=Array.from({length:3},(_,i)=>[0,1,2].filter(j=>graph&(1<<(3*i+j))));
  if(next.some((x,i)=>x.includes(i)))cycleGraphs++;
  for(let seed=0;seed<8;seed++){
   const f=[0,1,2].map(i=>!!(seed&(1<<i)));
   let changed=true;while(changed){changed=false;for(let i=0;i<3;i++)if(!f[i]&&next[i].some(j=>f[j])){f[i]=true;changed=true;}}
   for(let root=0;root<3;root++){
    const seen=new Set([root]),q=[root];for(let k=0;k<q.length;k++)for(const j of next[q[k]])if(!seen.has(j)){seen.add(j);q.push(j);}
    const expected=[...seen].some(i=>!!(seed&(1<<i)));
    if(f[root]!==expected)throw Error("fixed point mismatch");cases++;
   }
  }
 }
 // Witnesses for omitted transitive propagation and omitted cancel edge.
 const graph=[[1],[2],[]],seed=[false,false,true];
 const singlePass=seed.slice();for(let i=0;i<3;i++)singlePass[i] ||= graph[i].some(j=>singlePass[j]);
 if(singlePass[0]!==false)throw Error("single-pass witness lost");
 const outcomes=[false,false,true];if(outcomes.slice(0,2).some(Boolean)||!outcomes.some(Boolean))throw Error("cancel witness lost");
 return {cases,cycleGraphs,negative_controls:2};
}
console.log(JSON.stringify(suite()));
