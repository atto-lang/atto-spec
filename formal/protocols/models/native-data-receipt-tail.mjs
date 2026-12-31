// MODEL_ONLY: finite sequentially consistent atomic transitions, two operations.
// Existing aggregate gate, submitter turn and quarantine are abstracted; no source refinement, worker exit, or fairness proof.
function explore(mutant="correct"){
 // Two independently admitted data operations; atomic abstraction.
 // 0 absent,1 enrolling,2 queued,3 running,4 terminal subscriber,
 // 5 aggregate drained/hook,6 settled,7 quarantine,8 reject notify,
 // 9 discarded queued work, still charged until subscriber drain.
 const init=[0,0,0,0], key=s=>s.join(",");
 const acts=["stop","retire",...Array.from({length:2},(_,i)=>["enroll","publish","reject","start","return","discard","notify","hook","fail"].map(x=>[x,i])).flat()];
 const legacy=x=>[2,3,4,9].includes(x);
 const submitter=x=>[1,8].includes(x);
 const debt=x=>[1,2,3,4,5,7,8,9].includes(x);
 function step(s,a){
   let t=s.slice();
   if(a==="stop"){if(s[0])return null;t[0]=1;return t;}
   if(a==="retire"){
     if(!s[0]||s[1]||s.slice(2).some(x=>legacy(x)||submitter(x)||x===7))return null;
     if(mutant!=="legacy_only"&&s.slice(2).some(debt))return null;
     t[1]=1;return t;
   }
   const [op,i]=a,j=i+2,x=s[j];
   if(op==="enroll"&&x===0&&!s[0])t[j]=1;
   else if(op==="publish"&&x===1)t[j]=2;
   else if(op==="reject"&&x===1)t[j]=mutant==="reject_early"?6:8;
   else if(op==="start"&&x===2)t[j]=3;
   else if(op==="return"&&x===3)t[j]=4;
   else if(op==="discard"&&x===2)t[j]=9;
   else if(op==="notify"&&x===4)t[j]=mutant==="hook_early"?6:5;
   else if(op==="notify"&&[8,9].includes(x))t[j]=6;
   else if(op==="hook"&&x===5)t[j]=6;
   else if(op==="fail"&&[4,5,8,9].includes(x))t[j]=mutant==="failure_refund"?6:7;
   else return null;
   return t;
 }
 function check(s,t,a){
   if(t[1]&&t.slice(2).some(debt))return "retired with physical debt";
   if(s[1]&&key(s)!==key(t))return "retired state changed";
   if(Array.isArray(a)){
     const [op,i]=a,j=i+2;
     if(op==="reject"&&t[j]!==8)return "rejection refunded before notification";
     if(op==="notify"&&s[j]===4&&t[j]!==5)return "terminal notification refunded before hook exit";
     if(op==="fail"&&t[j]!==7)return "failure erased physical quarantine";
     if(s[5-j]!==t[5-j])return "peer operation changed";
   }
   return null;
 }
 let states=[init],seen=new Set([key(init)]),paths=[[]],edges=0,denied=0;
 for(let i=0;i<states.length;i++)for(const a of acts){
   let t=step(states[i],a);
   if(!t){denied++;continue;}edges++;
   let issue=check(states[i],t,a);
   if(issue)return {issue,witness:[...paths[i],a]};
   let k=key(t);if(!seen.has(k)){seen.add(k);states.push(t);paths.push([...paths[i],a]);}
 }
 return {states:states.length,edges,denied};
}
function run(){
 const baseline=explore(),mutants=Object.fromEntries(["legacy_only","reject_early","hook_early","failure_refund"].map(m=>[m,explore(m)]));
 if(baseline.issue||Object.values(mutants).some(x=>!x.witness))throw Error("verification failed");
 return {baseline,mutants};
}
const result=run();
if(JSON.stringify(result.baseline)!==JSON.stringify({"states":204,"edges":644,"denied":3436}))throw Error('unexpected census');
console.log(JSON.stringify(result));
