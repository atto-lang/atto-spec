// Bounded abstract trace refinement: named argument evaluation vs ABI slot permutation.
// Single invocation or two invocations of a stored immutable scalar factory.
// Symbolic effects/failures; no compiler, machine or heap implementation proof.
function verifyContextOrder() {
  function* permutations(xs){if(!xs.length){yield [];return;}for(let i=0;i<xs.length;i++)for(const rest of permutations(xs.filter((_,j)=>j!==i)))yield [xs[i],...rest];}
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  // Effects are symbolic ordered events; values deliberately distinguish every
  // capture and ordinary actual. A failed expression emits its own failure
  // and aborts the evaluation prefix.
  function oracle(order,fail,stored,calls){
    const trace=[],values=[],out=[];let count=0;
    function evalOne(label,value){trace.push("eval:"+label);if(label===fail){trace.push("fail:"+label);throw "expected";}return value;}
    try{
      for(const slot of order){values[slot]=evalOne("c"+slot,100+slot);}
      for(let call=0;call<calls;call++){
        const a=evalOne("a"+call,200+call);
        trace.push("invoke:"+call);count++;out.push([...values,a]);
      }
    }catch(e){if(e!=="expected")throw e;}
    return {trace,out,count,instanceReservations:0};
  }
  function lowered(order,fail,stored,calls,mutation=""){
    const trace=[],out=[],captures=[];let count=0,instanceReservations=0;
    const evalOne=(label,value)=>{trace.push("eval:"+label);if(label===fail){trace.push("fail:"+label);throw "expected";}return value;};
    function capture(){
      const actualOrder=mutation==="reorder"?[...order].sort((a,b)=>a-b):order;
      const actual=actualOrder.map(slot=>evalOne("c"+slot,100+slot));
      for(let i=0;i<actualOrder.length;i++)captures[actualOrder[i]]=actual[i];
    }
    try{
      if(mutation==="allocate")instanceReservations++;
      if(mutation==="hoist_argument")evalOne("a0",200);
      capture();
      for(let call=0;call<calls;call++){
        if(stored&&call>0&&mutation==="recapture")capture();
        const a=evalOne("a"+call,200+call);
        trace.push("invoke:"+call);count++;
        out.push([...(mutation==="wrong_slots"?[...captures].reverse():captures),a]);
      }
    }catch(e){if(e!=="expected")throw e;}
    return {trace,out,count,instanceReservations};
  }
  let orders=0,cases=0,denials=0;
  // Match the bounded production profile (1..8 Copy scalar captures).
  for(let n=1;n<=8;n++)for(const order of permutations(Array.from({length:n},(_,i)=>i))){
    orders++;
    for(const stored of [false,true]){
      const calls=stored?2:1;
      for(const fail of [null,...order.map(x=>"c"+x),...Array.from({length:calls},(_,i)=>"a"+i)]){
        const a=oracle(order,fail,stored,calls),b=lowered(order,fail,stored,calls);
        if(!equal(a,b))throw Error("refinement mismatch "+JSON.stringify({order,fail,stored,a,b}));
        cases++;if(fail!==null)denials++;
      }
    }
  }
  const mutants=[["reorder",[1,0],"c1",false,1],["recapture",[1,0],null,true,2],["wrong_slots",[1,0],null,false,1],["hoist_argument",[1,0],"c1",false,1],["allocate",[0],null,true,2]];
  for(const [m,o,f,s,c] of mutants)if(equal(oracle(o,f,s,c),lowered(o,f,s,c,m)))throw Error("mutation survived "+m);
  // Independent combinatorial census: sum n!, n!*(2n+5), n!*(2n+3).
  // Guard the traversal itself against incomplete exploration.
  if(orders!==46233||cases!==956923||denials!==864457)throw Error('incomplete full-arity traversal');
  return {permutations:orders,trace_cases:cases,failure_cases:denials,rejected_mutants:mutants.length};
}
console.log(JSON.stringify(verifyContextOrder()));
