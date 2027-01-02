// Signed i64 checked-division abstract proof-flow reference.
// Finite quotient of the value domain, not an implementation of the compiler.
// Assumes exact scalar SSA operand identities, no aliases and explicit writes.
// No claims about effects, arbitrary calls, LLVM poison, or production refinement.
function checkDivisionFlow() {
  // Six exhaustive signed-i64 safety equivalence classes:
  // numerator MIN or other; divisor zero, minus one, or other.
  const pairs = Array.from({length:6},(_,i)=>({n:Math.floor(i/3),d:i%3}));
  const members = s => pairs.filter((_,i)=>s & (1<<i));
  const mask = p => pairs.reduce((s,x,i)=>s|(p(x)?1<<i:0),0);
  const abstract = s => ({n:members(s).reduce((v,x)=>v|(1<<x.n),0),d:members(s).reduce((v,x)=>v|(1<<x.d),0)});
  const concretize = a => mask(x=>(a.n&(1<<x.n))&&(a.d&(1<<x.d)));
  const guard = (a,k,v) => ({...a,[k]:a[k]&v});
  const write = (a,k,v) => ({...a,[k]:v});
  const join = (a,b)=>({n:a.n|b.n,d:a.d|b.d});
  const safe = a => !(a.n&&a.d) || (!(a.d&1)&&!((a.n&1)&&(a.d&2)));
  const unsafe = x=>x.d===0||(x.n===0&&x.d===1);
  let transfers=0,joins=0,admissions=0;
  const require=(b,msg)=>{if(!b)throw Error(msg)};
  const verify=(s,a)=>{require((s&~concretize(a))===0,"unsound transfer");if(safe(a)){admissions++;require(!members(s).some(unsafe),"unsafe check elimination");}};
  for(let s=1;s<64;s++){
    const a=abstract(s);
    verify(s,a);
    for(const k of ["n","d"]){
      const max=k==="n"?4:8;
      for(let v=1;v<max;v++){
        const filtered=s&mask(x=>v&(1<<x[k]));
        if(filtered){verify(filtered,guard(a,k,v));transfers++;}
        const changed=mask(x=>members(s).some(y=>x[k==="n"?"d":"n"]===y[k==="n"?"d":"n"]&&(v&(1<<x[k]))));
        verify(changed,write(a,k,v));transfers++;
      }
    }
    for(let t=1;t<64;t++){verify(s|t,join(a,abstract(t)));joins++;}
  }
  const clean=abstract(mask(x=>x.n===1&&x.d===2));
  const badZero=abstract(mask(x=>x.n===1&&x.d===0));
  const badOverflow=abstract(mask(x=>x.n===0&&x.d===1));
  const defects = {
    staleDivisor: safe(clean)&&members(concretize(write(clean,"d",1))).some(unsafe),
    staleNumerator: safe({n:2,d:2})&&members(concretize(write({n:2,d:2},"n",1))).some(unsafe),
    intersectionJoin: safe({n:clean.n&badZero.n,d:clean.d&badZero.d})&&members(concretize(join(clean,badZero))).some(unsafe),
    missingOverflow: !(badOverflow.d&1)&&members(concretize(badOverflow)).some(unsafe)
  };
  require(Object.values(defects).every(Boolean),"mutation survived");
  return {scope:"ABSTRACT_MODEL_ONLY",nonemptyStates:63,transfers,joins,admissions,defects};
}
console.log(JSON.stringify(checkDivisionFlow()));
