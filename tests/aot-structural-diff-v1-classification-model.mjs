// Independent finite classification and abstract slot accounting model, not guest or compiler evidence.
function verifyStructuralDiff() {
  const assert=(b,m)=>{if(!b)throw Error(m)};
  // Finite algebra: 0 undeclared, 1 optional, 2 required.
  // Input: 0 absent, 1 valid, 2 wrong type, 3 constraint violation.
  // Unknown-field values are not type-checked by a closed schema.
  function oracle(schema,input,exact) {
    const out={missing:[],optional:[],extra:[],type:[],constraint:[]};
    for(let i=0;i<schema.length;i++){
      const s=schema[i],v=input[i];
      if(s===0){if(v!==0)out.extra.push(i);continue}
      if(v===0){out[s===2?"missing":"optional"].push(i);continue}
      if(v===2)out.type.push(i);
      if(v===3)out.constraint.push(i);
    }
    return {...out,valid:!(out.missing.length||out.type.length||out.constraint.length||(exact&&out.extra.length))};
  }
  function bitset(schema,input,exact) {
    let d=0n,r=0n,p=0n,t=0n,c=0n;
    for(let i=0;i<schema.length;i++){
      const b=1n<<BigInt(i);
      if(schema[i])d|=b;
      if(schema[i]===2)r|=b;
      if(input[i])p|=b;
      if(input[i]===2)t|=b;
      if(input[i]===3)c|=b;
    }
    const m=r&~p,o=d&~r&~p,e=p&~d,tm=t&d& p,cv=c&d&p;
    const unpack=x=>Array.from({length:schema.length},(_,i)=>i).filter(i=>Boolean(x&(1n<<BigInt(i))));
    return {missing:unpack(m),optional:unpack(o),extra:unpack(e),type:unpack(tm),constraint:unpack(cv),valid:(m|tm|cv|(exact?e:0n))===0n};
  }
  const digits=(v,n,b)=>Array.from({length:n},()=>{const d=v%b;v=Math.floor(v/b);return d});
  let cases=0,policyChecks=0,partitionChecks=0;
  for(let n=0;n<=5;n++)for(let s=0;s<3**n;s++)for(let v=0;v<4**n;v++){
    const schema=digits(s,n,3),input=digits(v,n,4);
    const a=bitset(schema,input,true),b=bitset(schema,input,false);
    for(const exact of [true,false]){
      const actual=exact?a:b;
      assert(JSON.stringify(actual)===JSON.stringify(oracle(schema,input,exact)),"oracle mismatch");
      const all=[actual.missing,actual.optional,actual.extra,actual.type,actual.constraint].flat();
      assert(new Set(all).size===all.length,"classification overlap");
      partitionChecks++;cases++;
    }
    assert(!a.valid||b.valid,"exact implies allow");
    assert(a.valid===(b.valid&&b.extra.length===0),"policy relation");
    policyChecks++;
  }
  // Partial storage abstract state machine. 0=absent, 1=present owned value,
  // 2=present explicit None. Move clears a slot without dropping its payload;
  // drop/replace destroys only a present owned value.
  let traces=0;
  function walk(state,created,moved,dropped,depth){
    assert(created===moved+dropped+(state===1?1:0),"ownership accounting");
    if(depth===0){traces++;return;}
    walk(1,created+1,moved,dropped+(state===1?1:0),depth-1);
    walk(2,created,moved,dropped+(state===1?1:0),depth-1);
    walk(0,created,moved,dropped+(state===1?1:0),depth-1);
    if(state!==0)walk(0,created,moved+(state===1?1:0),dropped,depth-1);
  }
  walk(0,0,0,0,8);
  return {cases,policyChecks,partitionChecks,partialTraces:traces};
}
console.log(JSON.stringify(verifyStructuralDiff()));
