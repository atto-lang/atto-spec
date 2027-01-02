// MODEL_ONLY: bounded three-extent partitions, allocation after coalesce; independent per-unit occupancy oracle. Negative witnesses are predicates, not executed mutant implementations.
function suite(){
 const sizes=[7,8,9,14,23],max=23;
 let cases=0,merges=0,splits=0,denied=0;const controls=new Set();
 for(const a of sizes)for(const b of sizes)for(const c of sizes)for(let mask=0;mask<8;mask++)for(let req=7;req<=23;req++){
  const before=[];let end=0;for(const [i,n] of [a,b,c].entries()){before.push({at:end,n,live:!!(mask&(1<<i)),gen:i+1});end+=n;}
  const occupancy=Array.from({length:end},(_,i)=>before.find(x=>x.at<=i&&i<x.at+x.n)?.live?1:0);
  const coalesced=before.map(x=>({...x}));
  for(let i=0;i+1<coalesced.length;){const x=coalesced[i],y=coalesced[i+1];if(!x.live&&!y.live&&x.n+y.n<=max){x.n+=y.n;x.gen=0;coalesced.splice(i+1,1);merges++;}else i++;}
  const adequate=coalesced.filter(x=>!x.live&&x.n>=req).sort((x,y)=>x.n-y.n||x.at-y.at)[0];
  const next=coalesced.map(x=>({...x}));let selected=null;
  if(adequate){const i=next.findIndex(x=>x.at===adequate.at),x=next[i],rest=x.n-req;if(rest>=7&&next.length<4){next.splice(i+1,0,{at:x.at+req,n:rest,live:false,gen:0});x.n=req;splits++;}x.live=true;x.gen=4;selected=x;}else denied++;
  let at=0;
  for(const x of next){if(x.at!==at||x.n<7||x.n>max)throw Error("partition");at+=x.n;}
  if(at!==end)throw Error("conservation");
  for(const x of before.filter(x=>x.live))if(!next.some(y=>JSON.stringify(x)===JSON.stringify(y)))throw Error("live extent modified");
  const actual=Array.from({length:end},(_,i)=>next.some(x=>x.live&&x.at<=i&&i<x.at+x.n)?1:0);
  const expected=occupancy.map((v,i)=>v||selected&&i>=selected.at&&i<selected.at+selected.n?1:0);
  if(actual.join()!==expected.join())throw Error("occupancy mismatch");
  if(selected&&before.some(x=>x.at===selected.at&&x.gen===selected.gen))throw Error("stale");
  // Actual counterexample predicates for deliberately invalid transformations.
  if(before.slice(0,-1).some((x,i)=>(x.live||before[i+1].live)&&x.n+before[i+1].n<=max))controls.add("merge_live");
  if(adequate&&adequate.n>req&&adequate.n-req<7)controls.add("undersized_split");
  if(selected&&before.some(x=>!x.live&&x.at===selected.at))controls.add("reuse_old_generation");
  cases++;
 }
 if(controls.size!==3)throw Error("missing negative witnesses");
 return {cases,merges,splits,denied,negative_witnesses:[...controls].sort()};
}
console.log(JSON.stringify(suite()));
