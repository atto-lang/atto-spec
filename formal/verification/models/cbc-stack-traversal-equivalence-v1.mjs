// Exhaustive bounded abstract expression semantics; not a compiler refinement proof.
function verifyStackTraversal(){
  // Every ordered full binary expression over six leaves and three operators,
  // up to four leaves; leaf visits and operations are observable.
  const values=[-128,-1,0,1,127,null], ops=['+','-','*'];
  function* trees(n){
    if(n===1){for(const x of values)yield {x};return}
    for(let k=1;k<n;k++)for(const l of trees(k))for(const r of trees(n-k))for(const op of ops)yield {l,r,op};
  }
  function checked(op,a,b){
    const v=op==='+'?a+b:op==='-'?a-b:a*b;
    if(v < -128||v>127)throw 'overflow';
    return v;
  }
  function recursive(t,trace){
    if(!('op' in t)){trace.push(['leaf',t.x]);if(t.x===null)throw 'leaf-failure';return t.x}
    const a=recursive(t.l,trace),b=recursive(t.r,trace);
    trace.push(['op',t.op,a,b]);return checked(t.op,a,b)
  }
  function iterative(t,trace,mutant){
    if(!('op' in t)){trace.push(['leaf',t.x]);if(t.x===null)throw 'leaf-failure';return t.x}
    const stack=[];let left=t;
    while('op' in left){stack.push([left.op,left.r]);left=left.l}
    let acc=iterative(left,trace,mutant);
    if(mutant!=='reverse-spine')stack.reverse();
    for(const [op,r] of stack){
      const b=iterative(r,trace,mutant);
      trace.push(['op',op,acc,b]);
      if(mutant==='wrap-overflow'){
        let v=op==='+'?acc+b:op==='-'?acc-b:acc*b;
        acc=((v+128)%256+256)%256-128;
      }else acc=checked(op,acc,b);
    }
    return acc
  }
  function run(fn,t){const trace=[];try{return {value:fn(t,trace),trace}}catch(e){return {error:String(e),trace}}}
  let examined=0,success=0,overflow=0,leafFailure=0;
  const defects={'reverse-spine':null,'wrap-overflow':null};
  for(let n=1;n<=4;n++)for(const t of trees(n)){
    const a=run(recursive,t),b=run(iterative,t);examined++;
    if(JSON.stringify(a)!==JSON.stringify(b))throw Error('equivalence failure: '+JSON.stringify(t));
    if(a.error==='overflow')overflow++;else if(a.error==='leaf-failure')leafFailure++;else success++;
    for(const m of Object.keys(defects))if(defects[m]===null&&JSON.stringify(a)!==JSON.stringify(run((t,tr)=>iterative(t,tr,m),t)))defects[m]=t;
  }
  if(Object.values(defects).some(x=>x===null))throw Error('mutation survived');
  return {examined,success,overflow,leafFailure,defects};
}
console.log(JSON.stringify(verifyStackTraversal(),null,2));
