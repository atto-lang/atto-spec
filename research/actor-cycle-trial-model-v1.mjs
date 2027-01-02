// Host-only trial-deletion abstraction: three live nodes; atomic candidate batch.
import assert from 'node:assert/strict';
const N=3, ALL=(1<<N)-1, bit=i=>1<<i;
function closure(edges, roots){
  let live=roots;
  for(;;){let next=live;for(let i=0;i<N;i++)if(live&bit(i))next|=edges[i];
    if(next===live)return live;live=next;}
}
function trial(edges, roots, candidate, mutant=''){
  const residual=Array(N).fill(0);
  for(let i=0;i<N;i++){
    if((roots&bit(i))&&mutant!=='omit_roots')residual[i]++;
    for(let j=0;j<N;j++)if(edges[i]&bit(j))residual[j]++;
  }
  for(let i=0;i<N;i++)if((candidate&bit(i))||mutant==='subtract_external'){
    for(let j=0;j<N;j++)if((candidate&bit(j))&&(edges[i]&bit(j)))residual[j]--;
  }
  let retained=0;const work=[];
  function shade(i){if((candidate&bit(i))&&!(retained&bit(i))){retained|=bit(i);work.push(i);}}
  for(let i=0;i<N;i++)if(residual[i]>0)shade(i);
  while(work.length){const i=work.pop();if(mutant==='omit_propagation')continue;
    for(let j=0;j<N;j++)if(edges[i]&bit(j))shade(j);}
  return candidate&~retained;
}
let cases=0,fullCases=0,conservative=0;
const witnesses={omit_roots:0,subtract_external:0,omit_propagation:0};
for(let encoding=0;encoding<(1<<(N*N));encoding++){
  const edges=Array.from({length:N},(_,i)=>(encoding>>(N*i))&ALL);
  for(let roots=0;roots<=ALL;roots++)for(let candidate=0;candidate<=ALL;candidate++){
    const reachable=closure(edges,roots),protectedSet=closure(edges,roots|(ALL&~candidate));
    const expected=candidate&~protectedSet,result=trial(edges,roots,candidate);
    assert.equal(result,expected);assert.equal(result&reachable,0);
    if(candidate===ALL){assert.equal(result,ALL&~reachable);fullCases++;}
    if(result!==(candidate&~reachable))conservative++;
    for(const m of Object.keys(witnesses))if(trial(edges,roots,candidate,m)!==expected)witnesses[m]++;
    cases++;
  }
}
for(const n of Object.values(witnesses))assert.ok(n>0);
assert.equal(cases,32768);
assert.equal(trial([2,1,0],0,3),3,'unrooted cycle');
assert.equal(trial([2,1,0],1,3),0,'rooted cycle');
assert.equal(trial([2,1,1],0,3),0,'outside candidate edge conservatively protects cycle');
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',cases,fullCases,conservative,witnesses}));
