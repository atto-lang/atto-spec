// Exhaustive host-only comparison: four allocated nodes, edges only to lower slots.
import assert from 'node:assert/strict';
const N=4, ALL=(1<<N)-1, bit=i=>1<<i;
const pairs=[];for(let i=0;i<N;i++)for(let j=0;j<i;j++)pairs.push([i,j]);
function reachable(roots,edges){let r=roots;for(;;){let next=r;for(let i=0;i<N;i++)if(r&bit(i))next|=edges[i];if(next===r)return r;r=next;}}
function drop(s,i,edges,mutant){const t={roots:s.roots&~bit(i),live:s.live,refs:s.refs.slice()};const work=[];
  const dec=j=>{assert(t.live&bit(j));assert(t.refs[j]>0);if(--t.refs[j]===0)work.push(j);};
  dec(i);while(work.length){const j=work.pop();t.live&=~bit(j);for(let k=0;k<N;k++)if(edges[j]&bit(k)){if(!mutant)dec(k);}}
  return t;
}
function verify(s,edges){assert.equal(s.live,reachable(s.roots,edges));const refs=Array(N).fill(0);for(let i=0;i<N;i++)if(s.live&bit(i)){if(s.roots&bit(i))refs[i]++;for(let j=0;j<N;j++)if(edges[i]&bit(j)){assert(s.live&bit(j));refs[j]++;}}assert.deepEqual(s.refs,refs);}
let graphs=0,states=0,transitions=0,mutationWitnesses=0;
for(let code=0;code<(1<<pairs.length);code++){
  const edges=Array(N).fill(0);pairs.forEach(([i,j],k)=>{if(code&bit(k))edges[i]|=bit(j);});
  const refs=Array(N).fill(1);for(const e of edges)for(let j=0;j<N;j++)if(e&bit(j))refs[j]++;
  const initial={roots:ALL,live:ALL,refs};const q=[initial],seen=new Set([JSON.stringify(initial)]);graphs++;
  for(let k=0;k<q.length;k++){const s=q[k];verify(s,edges);states++;
    for(let i=0;i<N;i++)if(s.roots&bit(i)){const t=drop(s,i,edges,false);verify(t,edges);transitions++;const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push(t);}try{verify(drop(s,i,edges,true),edges);}catch{mutationWitnesses++;}}
  }
}
assert.equal(graphs,64);assert.equal(states,1024);assert.equal(transitions,2048);assert.ok(mutationWitnesses);
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',graphs,states,transitions,mutationWitnesses}));
