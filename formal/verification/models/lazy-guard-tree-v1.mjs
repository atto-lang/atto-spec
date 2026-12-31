// Independent finite tree interpreter vs lowered conditional interpreter.
// Abstract operands return false/true/error, recording visitation order.
// Exhaust all ordered full binary shapes with four leaves and all operator/outcome assignments.
// MODEL_ONLY: no production parser, checker, emitter or runtime refinement.
import assert from 'node:assert/strict';
function trees(first,n) {
  if(n===1) return [{leaf:first}];
  const out=[];
  for(let split=1;split<n;split++)
    for(const a of trees(first,split)) for(const b of trees(first+split,n-split))
      for(const op of ['and','or']) out.push({op,a,b});
  return out;
}
function source(t,vals,trace){
  if('leaf' in t){trace.push(t.leaf);return vals[t.leaf];}
  const a=source(t.a,vals,trace);
  if(a===2)return 2;
  if(t.op==='and')return a===0?0:source(t.b,vals,trace);
  return a===1?1:source(t.b,vals,trace);
}
function lower(t){
  if('leaf' in t)return t;
  return {cond:lower(t.a),yes:t.op==='and'?lower(t.b):{constant:1},no:t.op==='and'?{constant:0}:lower(t.b)};
}
function target(t,vals,trace){
  if('leaf' in t){trace.push(t.leaf);return vals[t.leaf];}
  if('constant' in t)return t.constant;
  const c=target(t.cond,vals,trace);
  if(c===2)return 2;
  return target(c===1?t.yes:t.no,vals,trace);
}
let cases=0;
for(const t of trees(0,4))for(let code=0;code<81;code++){
  const vals=Array.from({length:4},(_,i)=>Math.floor(code/3**i)%3);
  const a=[],b=[];
  assert.equal(source(t,vals,a),target(lower(t),vals,b));
  assert.deepEqual(a,b);
  cases++;
}
assert.equal(cases,3240);
console.log('LAZY_GUARD_TREE_MODEL_PASS cases='+cases);
