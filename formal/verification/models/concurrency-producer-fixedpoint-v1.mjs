// MODEL_ONLY: independent finite abstract dependency checker, not compiler fact extraction.
// A least producer fixed point proves possibility, never universal eventual completion.
// A rank check covers supplied mandatory waits only; capacities and scheduling are not modeled.
function analyze(model) {
  const fail = reason => ({ok:false, reason});
  if (!model || !Array.isArray(model.nodes) || model.nodes.length < 1 || model.nodes.length > 64 || !Array.isArray(model.waits) || model.waits.length > 4096) return fail('MODEL_SHAPE');
  const ids = new Map();
  const validId = x => typeof x === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(x);
  for (const n of model.nodes) {
    if (!n || !validId(n.id) || ids.has(n.id) || !Number.isSafeInteger(n.rank) || n.rank < 0 ||
        !Array.isArray(n.alternatives) || n.alternatives.length > 64 || typeof n.required !== 'boolean') return fail('NODE_SHAPE');
    ids.set(n.id,n);
  }
  for (const n of model.nodes) {
    const clauses = new Set();
    for (const clause of n.alternatives) {
      if (!Array.isArray(clause) || clause.length > 64 || new Set(clause).size !== clause.length || clause.some(x=>!ids.has(x))) return fail('DEPENDENCY_SHAPE');
      const key = JSON.stringify([...clause].sort());
      if (clauses.has(key)) return fail('DUPLICATE_ALTERNATIVE');
      clauses.add(key);
    }
  }
  const seen = new Set();
  for (const edge of model.waits) {
    if (!Array.isArray(edge) || edge.length!==2 || edge.some(x=>!ids.has(x))) return fail('WAIT_SHAPE');
    const key=JSON.stringify(edge);
    if (seen.has(key)) return fail('DUPLICATE_WAIT');
    seen.add(key);
    if (ids.get(edge[0]).rank >= ids.get(edge[1]).rank) return fail('WAIT_RANK');
  }
  // A conjunction is enabled only after ALL producers in it become possible.
  // Alternatives are OR; an empty clause represents an independently admitted seed.
  // [] is no producer, not an independently admitted seed.
  const possible=new Set(), layers=[];
  for (let i=0;i<model.nodes.length;i++) {
    const next=model.nodes.filter(n=>!possible.has(n.id)&&n.alternatives.some(c=>c.every(p=>possible.has(p)))).map(n=>n.id).sort();
    if (!next.length) break;
    for (const id of next) possible.add(id);
    layers.push(next);
  }
  const unresolved=model.nodes.filter(n=>n.required&&!possible.has(n.id)).map(n=>n.id).sort();
  return {ok:true,scope:'MODEL_ONLY',representedWaitOrder:true,possible:[...possible].sort(),layers,unresolved};
}

function qualify(check) {
  const eq=(x,y,label)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error(label+': '+JSON.stringify(x)+' != '+JSON.stringify(y));};
  const ids=['a','b','c'];
  const choices=[[]];
  for(let mask=1;mask<8;mask++){
    const subset=ids.filter((_,i)=>mask&(1<<i));
    choices.push([subset]);
    if(subset.length>1)choices.push(subset.map(x=>[x]));
  }
  choices.push([[]]);
  let count=0;
  for(const a of choices)for(const b of choices)for(const c of choices) {
    const alternatives=[a,b,c];
    const nodes=ids.map((id,i)=>({id,rank:i,required:true,alternatives:alternatives[i]}));
    const result=check({nodes,waits:[]});
    // Independent least-fixed-point oracle: intersection of all sets closed under the rules.
    // A seed is an empty conjunction, so every closed set must contain it.
    let intersection=7;
    for(let mask=0;mask<8;mask++){
      const closure=nodes.every((n,i)=>(mask&(1<<i))||!n.alternatives.some(cl=>cl.every(x=>mask&(1<<ids.indexOf(x)))));
      if(closure)intersection&=mask;
    }
    eq(result.ok,true,'valid model');
    eq(result.possible,ids.filter((_,i)=>intersection&(1<<i)),'least fixed point');
    eq(result.unresolved,ids.filter((_,i)=>!(intersection&(1<<i))),'required unresolved');
    count++;
  }
  const n=(id,rank,alternatives,required=true)=>({id,rank,alternatives,required});
  const graph=(nodes,waits=[])=>({nodes,waits});
  const cases=[
    [graph([n('a',0,[['b']]),n('b',1,[['a']])]),['a','b']],
    [graph([n('a',0,[['b'],[]]),n('b',1,[['a']])]),[]],
    [graph([n('a',0,[['b','c']]),n('b',1,[[]]),n('c',2,[])]),['a','c']],
    [graph([n('a',0,[['b'],['c']]),n('b',1,[[]]),n('c',2,[],false)]),[]],
    [graph([n('a',0,[]),n('b',1,[[]])],[['a','b']]),['a']]
  ];
  for(const [g,unresolved] of cases)eq(check(g).unresolved,unresolved,'directed producer case');
  const invalid=[
    [graph([n('a',0,[[]]),n('b',1,[[]])],[['a','b'],['b','a']]),'WAIT_RANK'],
    [graph([n('a',0,[[]]),n('b',0,[[]])],[['a','b']]),'WAIT_RANK'],
    [graph([n('a',0,[[]])],[['a','a']]),'WAIT_RANK'],
    [graph([n('a',0,[['missing']])]),'DEPENDENCY_SHAPE'],
    [graph([n('a',0,[['a','a']])]),'DEPENDENCY_SHAPE'],
    [graph([n('a',0,[[],[]])]),'DUPLICATE_ALTERNATIVE'],
    [graph([n('a',0,[[]]),n('a',1,[[]])]),'NODE_SHAPE'],
    [graph([n('a',Number.MAX_SAFE_INTEGER+1,[[]])]),'NODE_SHAPE'],
    [graph([n('a',0,[[]]),n('b',1,[[]])],[['a','b'],['a','b']]),'DUPLICATE_WAIT'],
    [graph([n('a',0,[[]])],[['a','missing']]),'WAIT_SHAPE'],
    [graph([]),'MODEL_SHAPE']
  ];
  for(const [g,reason] of invalid)eq(check(g),{ok:false,reason},'malformed or invalid certificate');
  return {models:count,directed:cases.length,negative:invalid.length};
}

console.log(JSON.stringify({scope:'MODEL_ONLY',...qualify(analyze)}));
