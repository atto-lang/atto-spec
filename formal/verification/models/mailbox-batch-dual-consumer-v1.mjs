// MODEL_ONLY. Two physical slots, one staging transaction, two consumers, three tickets. Atomic serialized transitions, no runtime refinement, weak memory, liveness or allocator claim.
const explore = function explore(mut="none"){
 // Two slots, one staging transaction, two independent consumers, max three admitted tickets.
 // DATA admission linearizes at atomic batch commit; CONTROL is independent of DATA capacity.
 const init={closed:false,done:false,retired:false,ctrl:0,batch:[],slots:[{p:"free",seq:0,owner:-1},{p:"free",seq:0,owner:-1}],next:1,claims:[],del:[],can:[],charge:0};
 const acts=[["close"],["done"],["retire"],["control"],["take_control"],["begin",0],["begin",1],["begin",2],["commit"],["abort"]];
 for(let i=0;i<2;i++){acts.push(["stage",i],["release",i],["fail_release",i]);for(let o=0;o<2;o++)acts.push(["claim",i,o],["finish",i,o]);}
 const terminal=p=>["delivered","cancelled","aborted"].includes(p);
 function step(s,a){
  const [op,i,o]=a,x=s.slots[i],z=JSON.parse(JSON.stringify(s)),y=z.slots[i];
  if(s.retired)return null;
  if(op==="begin"){
   const ids=i===2?[0,1]:[i];
   if(s.closed||s.batch.length||ids.some(k=>s.slots[k].p!=="free"))return null;
   z.batch=ids;for(const k of ids)z.slots[k]={p:"reserved",seq:0,owner:-1};z.charge+=ids.length;return z;
  }
  if(op==="stage"){if(s.closed||!s.batch.includes(i)||x.p!=="reserved")return null;y.p="staged";return z;}
  if(op==="commit"){
   if((s.closed&&mut!=="late-commit")||!s.batch.length||s.next+s.batch.length>4|| (s.batch.some(k=>s.slots[k].p!=="staged")&&mut!=="partial-commit"))return null;
   const ids=mut==="partial-commit"?s.batch.filter(k=>s.slots[k].p==="staged"):s.batch;
   if(!ids.length)return null;
   for(const k of ids)z.slots[k]={p:"queued",seq:z.next++,owner:-1};z.batch=[];return z;
  }
  if(op==="abort"){if(!s.batch.length)return null;for(const k of s.batch)z.slots[k].p="aborted";z.batch=[];return z;}
  if(op==="claim"){
   if(s.closed||x.p!=="queued"||s.slots.some(v=>v.p==="running"&&v.owner===o))return null;
   if(s.slots.some(v=>v.p==="queued"&&v.seq<x.seq)&&mut!=="skip-fifo")return null;
   y.p="running";y.owner=o;z.claims.push(x.seq);return z;
  }
  if(op==="finish"){if(x.p!=="running"||(x.owner!==o&&mut!=="wrong-consumer"))return null;y.p="delivered";y.owner=-1;z.del.push(x.seq);return z;}
  if(op==="close"){if(s.closed)return null;z.closed=true;for(const v of z.slots)if(v.p==="queued"){v.p="cancelled";z.can.push(v.seq);}else if(v.p==="running"&&mut==="cancel-running"){v.p="cancelled";z.can.push(v.seq);v.owner=-1;}return z;}
  if(op==="control"){if(s.ctrl||s.done||(s.charge===2&&mut==="control-starved"))return null;z.ctrl=1;return z;}
  if(op==="take_control"){if(!s.ctrl)return null;z.ctrl=0;return z;}
  if(op==="release"||op==="fail_release"){
   if(!terminal(x.p))return null;
   if(op==="release"){z.slots[i]={p:"free",seq:0,owner:-1};z.charge--;}
   else {y.p="quarantined";if(mut==="early-refund")z.charge--;}return z;
  }
  if(op==="done"){if(s.done||!s.closed||s.ctrl||s.batch.length||s.slots.some(v=>v.p==="queued"||v.p==="running"))return null;z.done=true;return z;}
  if(op==="retire"){if(!s.done||(s.charge&&mut!=="early-retire"))return null;z.retired=true;return z;}
  return null;
 }
 function check(s,a,z){
  const [op,i,o]=a;
  if(op==="commit"&&(s.closed||s.batch.some(k=>s.slots[k].p!=="staged")||z.next-s.next!==s.batch.length))return "atomic staged admission";
  if(op==="finish"&&s.slots[i].owner!==o)return "consumer ownership";
  if(op==="close"&&s.slots.some((v,k)=>v.p==="running"&&z.slots[k].p!=="running"))return "running ownership survives close";
  if(z.claims.some((v,k)=>k&&v<=z.claims[k-1]))return "FIFO claim order";
  const live=z.slots.filter(v=>["queued","running"].includes(v.p)).map(v=>v.seq),all=[...live,...z.del,...z.can];
  if(all.length!==z.next-1||new Set(all).size!==all.length||all.some(n=>n<1||n>=z.next))return "logical conservation";
  if(z.charge!==z.slots.filter(v=>v.p!=="free").length)return "physical charge conservation";
  if(z.batch.length!==z.slots.filter(v=>["reserved","staged"].includes(v.p)).length)return "staging ownership";
  if(z.retired&&z.charge!==0)return "retirement quiescence";
  return null;
 }
 const q=[{s:init,trace:[]}],seen=new Set([JSON.stringify(init)]);let edges=0,enabled=0,dual=0,reversed=0,quarantine=0,retired=0,fullControl=0;
 for(let k=0;k<q.length;k++){const {s,trace}=q[k];dual+=Number(s.slots.every(v=>v.p==="running"));reversed+=Number(s.del.some((v,j)=>j&&v<s.del[j-1]));quarantine+=Number(s.slots.some(v=>v.p==="quarantined"));retired+=Number(s.retired);fullControl+=Number(s.charge===2&&s.ctrl===1);
 for(const a of acts){edges++;const z=step(s,a);if(!z){if(a[0]==="control"&&!s.ctrl&&!s.done&&!s.retired)return {bad:"CONTROL must remain admissible at DATA capacity",trace:[...trace,a],states:seen.size,edges};continue;}enabled++;const bad=check(s,a,z);if(bad)return {bad,trace:[...trace,a],states:seen.size,edges};const key=JSON.stringify(z);if(!seen.has(key)){seen.add(key);q.push({s:z,trace:[...trace,a]});}}
 }
 return {states:seen.size,edges,enabled,denied:edges-enabled,dual,reversed,quarantine,retired,fullControl};
};
const modes=["partial-commit","late-commit","skip-fifo","wrong-consumer","cancel-running","early-refund","early-retire","control-starved"];
const baseline=explore(),mutants=modes.map(m=>({m,...explore(m)}));
if(baseline.bad||!baseline.dual||!baseline.reversed||!baseline.quarantine||!baseline.fullControl||mutants.some(x=>!x.bad))throw Error(JSON.stringify({baseline,mutants}));
console.log(JSON.stringify({baseline,mutants}));
