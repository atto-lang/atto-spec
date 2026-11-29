// Bounded abstract reference model; not an Atto parser/compiler or guest proof.
function model(){
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let schedules=0,orientations=0,mutationCaught=0;
 const kinds=["defer","recover"], ends=["normal","raise","cancel"];
 const forms=["keyword-grouped","keyword-bare","input-first"];
 // Abstract trace semantics: a successful registration owns one frame slot.
 function machine(ops,end,mutant=""){
  let trace=[],stack=[],live=new Set(),mode=end;
  for(let i=0;i<ops.length;i++){
   const [kind,ok,form]=ops[i];trace.push(["evaluate",i]);
   if(!ok){mode="raise";if(mutant==="partial") {stack.push([kind,i]);live.add(i);}break;}
   if(!forms.includes(form))throw Error("invalid form");
   trace.push(["capture",i]);stack.push([kind,i]);live.add(i);
   if(mutant==="eager")trace.push(["invoke",i]);
  }
  if(mutant==="fifo")stack.reverse();
  for(const [kind,i] of stack.reverse()){
   if(kind==="defer"||(mode==="raise"&&kind==="recover")){
    trace.push(["invoke",i]);
    if(kind==="recover")mode="normal"; // abstract consuming recovery
   }
   if(!live.delete(i))throw Error("double release");
   if(mutant!=="leak")trace.push(["release",i]);
  }
  if(live.size)throw Error("live slots");
  return trace;
 }
 // Separate declarative oracle uses maximal successful prefix.
 function oracle(ops,end){
  const failure=ops.findIndex(o=>!o[1]),n=failure<0?ops.length:failure;
  const trace=Array.from({length:n},(_,i)=>[["evaluate",i],["capture",i]]).flat();
  if(failure>=0)trace.push(["evaluate",n]);
  let error=failure>=0||end==="raise";
  for(let i=n-1;i>=0;i--){
   if(ops[i][0]==="defer"||error){trace.push(["invoke",i]);if(ops[i][0]==="recover")error=false;}
   trace.push(["release",i]);
  }
  return trace;
 }
 function check(ops){
  for(const end of ends){
   const expected=oracle(ops,end);
   for(const form of forms){
    const variant=ops.map(([k,b])=>[k,b,form]);
    if(!eq(machine(variant,end),expected))throw Error("trace discrepancy");
    orientations++;
   }
   for(const mut of ["partial","eager","fifo","leak"])if(!eq(machine(ops,end,mut),expected))mutationCaught++;
   schedules++;
  }
 }
 function enumerate(ops,depth){
  check(ops);
  if(depth)for(const k of kinds)for(const ok of [true,false])enumerate([...ops,[k,ok,forms[0]]],depth-1);
 }
 enumerate([],5);
 // Independent product binding projection versus recursively traversing pattern.
 function project(pattern,value,path=[],out=[]){
  if(Array.isArray(pattern)){
   if(!Array.isArray(value)||pattern.length!==value.length)throw Error("shape");
   pattern.forEach((p,i)=>project(p,value[i],[...path,i],out));
  }else if(pattern!=="_")out.push([pattern,path]);
  return out;
 }
 function traverse(pattern,value,out=[]){
  if(Array.isArray(pattern))pattern.forEach((p,i)=>traverse(p,value[i],out));
  else if(pattern!=="_")out.push([pattern,value]);
  return out;
 }
 let bindingCases=0;
 for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++)for(let z=-3;z<=3;z++){
  for(const [p,v] of [[["x","y","z"],[x,y,z]],[["x","_","z"],[x,y,z]],[[["x","y"],"z"],[[x,y],z]]]){
   const got=project(p,v).map(([name,path])=>[name,path.reduce((a,i)=>a[i],v)]);
   if(!eq(got,traverse(p,v)))throw Error("projection mismatch");
   bindingCases++;
  }
 }
 if(!mutationCaught)throw Error("mutation controls ineffective");
 return {schedules,orientations,bindingCases,mutationCaught};
}
console.log(JSON.stringify(model()));
