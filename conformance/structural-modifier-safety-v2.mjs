// Host-only bounded reference; not compiler or guest evidence.
import assert from 'node:assert/strict';
const modes=['','+','-','!','!+','!-'];
const guards=['witness','identity','generation','layout','field','bounds','visible','lease','actor','epoch'];
const keys=[...guards,'typed','narrowed','mutable','comparable','equal'];
const allow=(s,t,v,omit='')=>guards.every(k=>k===omit||s[k])&&!s.mutable&&(!t||s.typed||s.narrowed)&&(!v||(s.comparable&&s.equal));
let checks=0, mutants=new Set();
for(let b=0;b<2**keys.length;b++){
  const s=Object.fromEntries(keys.map((k,i)=>[k,!!(b&(1<<i))]));
  for(const t of [false,true])for(const v of [false,true]){
    const expected=guards.every(k=>s[k])&&!s.mutable&&(!t||s.typed||s.narrowed)&&(!v||s.comparable&&s.equal);
    assert.equal(allow(s,t,v),expected); checks++;
    if(allow(s,t,v)){assert(guards.every(k=>s[k]));assert(!s.mutable);}
  }
  for(const g of guards)if(allow(s,false,false,g)&&!allow(s,false,false))mutants.add(g);
}
assert.equal(mutants.size,guards.length);
const events=[[],['identity','generation'],['generation','layout'],['epoch'],['lease'],['actor'],['lease'],['visible'],['identity','bounds']];
let traces=0;
for(let i=0;i<events.length;i++)for(let j=0;j<events.length;j++){
  const changed=new Set([...events[i],...events[j]]);
  const s=Object.fromEntries(keys.map(k=>[k,!changed.has(k)]));s.mutable=false;
  assert.equal(allow(s,true,true),i===0&&j===0);traces++;
}
const values=[null,['int',0],['int',1],['bool',false],['Option<int>',null],['string','0']];
const ruleChoices=[null,...values.slice(1).flatMap(value=>[false,true].map(optional=>({value,optional})))];
const names=['x','y','z'];
function* rows(choices){for(const x of choices)for(const y of choices)for(const z of choices)yield new Map([x,y,z].flatMap((v,i)=>v===null?[]:[[names[i],v]]));}
function match(r,a,m){
  if(m.includes('!')&&[...a.keys()].some(k=>!r.has(k)))return false;
  for(const [k,q] of r){
    if(!a.has(k)){if(!q.optional)return false;continue;}
    const v=a.get(k);if(!m.includes('-')&&v[0]!==q.value[0])return false;
    if(m.includes('+')&&v[1]!==q.value[1])return false;
  }return true;
}
function oracle(r,a,m){
  const missing=[...r].some(([k,q])=>!q.optional&&!a.has(k));
  const extra=[...a.keys()].some(k=>!r.has(k));
  const common=[...a].filter(([k])=>r.has(k));
  const typed=common.every(([k,v])=>r.get(k).value[0]===v[0]);
  const equal=common.every(([k,v])=>JSON.stringify(r.get(k).value)===JSON.stringify(v));
  return !missing&&(!m.includes('!')||!extra)&&(m.includes('-')||typed)&&(!m.includes('+')||equal);
}
let rowChecks=0;
for(const r of rows(ruleChoices))for(const a of rows(values))for(const m of modes){assert.equal(match(r,a,m),oracle(r,a,m));rowChecks++;}
console.log(JSON.stringify({guardChecks:checks,omittedGuardMutants:mutants.size,transitionTraces:traces,rowChecks,evidence:'HOST_ONLY'}));
