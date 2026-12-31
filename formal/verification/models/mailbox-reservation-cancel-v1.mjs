// Two producers, two non-reusable tokens per producer per epoch, capacity two.
// Bounded atomic model: reservation is charged before publication; commit linearizes publication.
// MODEL_ONLY, not runtime linearizability or scheduler liveness evidence.
function exploreReservation(mutant="none"){
 const CAP=2,EPOCHS=2,N=4,phaseOrder=["active","cancelling","terminal"];
 const own=id=>id<2?0:1;
 const init=g=>({g,phase:"active",status:Array(N).fill("fresh"),queue:[],committed:[]});
 const actions=[];
 for(let g=1;g<=EPOCHS;g++){
  for(let p=0;p<2;p++)for(let id=0;id<N;id++)for(const kind of ["reserve","commit","abort"])actions.push({g,p,id,kind});
  for(const kind of ["dispatch","cancel","cleanup","restart"])actions.push({g,kind});
 }
 const key=s=>JSON.stringify(s);
 const clone=s=>JSON.parse(key(s));
 const reserved=s=>s.status.filter(x=>x==="reserved").length;
 const charge=s=>reserved(s)+s.queue.length;
 function step(s,a){
  const n=clone(s);
  if(a.g!==s.g&&mutant!=="ignore-epoch")return n;
  const k=a.kind,id=a.id,st=s.status[id];
  if(["reserve","commit","abort"].includes(k)&&own(id)!==a.p&&mutant!=="ignore-owner")return n;
  switch(k){
   case "reserve":
    if(s.phase==="active"&&(st==="fresh"||(mutant==="reuse-abort"&&st==="aborted"))&&(mutant==="ignore-reserved"?s.queue.length:charge(s))<CAP)n.status[id]="reserved";break;
   case "commit":
    if((s.phase==="active"||(mutant==="late-commit"&&s.phase==="cancelling"))&&(st==="reserved"||(mutant==="skip-reserve"&&st==="fresh"))){n.status[id]="queued";n.queue.push(id);n.committed.push(id);}break;
   case "abort":if(s.phase!=="terminal"&&st==="reserved")n.status[id]="aborted";break;
   case "dispatch":if(s.phase==="active"&&s.queue.length){const v=mutant==="lifo"?n.queue.pop():n.queue.shift();n.status[v]="delivered";}break;
   case "cancel":if(s.phase==="active")n.phase="cancelling";break;
   case "cleanup":if(s.phase==="cancelling"){
    n.phase="terminal";for(const v of n.queue)n.status[v]="dropped";n.queue=[];
    if(mutant!=="leak-reservation")for(let i=0;i<N;i++)if(n.status[i]==="reserved")n.status[i]="revoked";
   }break;
   case "restart":if(s.phase==="terminal"&&s.g<EPOCHS)return init(s.g+1);break;
  }
  return n;
 }
 function check(s,a,n){
  const changed=key(s)!==key(n);
  if(a.g!==s.g&&changed)return "stale-epoch";
  if(["reserve","commit","abort"].includes(a.kind)&&a.p!==own(a.id)&&changed)return "producer-isolation";
  if(n.g!==s.g){if(s.phase!=="terminal"||a.kind!=="restart"||n.g!==s.g+1||key(n)!==key(init(n.g)))return "restart-fence";return null;}
  if(phaseOrder.indexOf(n.phase)<phaseOrder.indexOf(s.phase))return "phase-regression";
  if(charge(n)>CAP)return "capacity";
  if(n.phase==="terminal"&&charge(n)!==0)return "terminal-debt";
  if(new Set(n.committed).size!==n.committed.length||new Set(n.queue).size!==n.queue.length)return "duplicate-commit";
  const accounted=n.status.map((x,id)=>({x,id})).filter(v=>["queued","delivered","dropped"].includes(v.x)).map(v=>v.id);
  if(accounted.length!==n.committed.length||!accounted.every(id=>n.committed.includes(id)))return "message-conservation";
  if(n.queue.length!==n.status.filter(x=>x==="queued").length||n.queue.some(id=>n.status[id]!=="queued"))return "queue-accounting";
  if(n.committed.filter(id=>n.status[id]==="queued").join(",")!==n.queue.join(","))return "queue-order";
  let undelivered=false;for(const id of n.committed){if(n.status[id]!=="delivered")undelivered=true;else if(undelivered)return "fifo";}
  if(s.phase!=="active"&&["reserve","commit","dispatch"].includes(a.kind)&&changed)return "late-operation";
  const transitions={fresh:["fresh","reserved"],reserved:["reserved","queued","aborted","revoked"],queued:["queued","delivered","dropped"],aborted:["aborted"],delivered:["delivered"],dropped:["dropped"],revoked:["revoked"]};
  for(let i=0;i<N;i++)if(!transitions[s.status[i]].includes(n.status[i]))return "illegal-token-transition";
  if(a.kind==="commit"&&changed&&s.status[a.id]!=="reserved")return "missing-reservation";
  if(a.kind==="commit"&&changed&&charge(n)!==charge(s))return "commit-charge";
  if(a.kind==="cleanup"&&a.g===s.g&&s.phase==="cancelling"&&(n.phase!=="terminal"||charge(n)!==0))return "cleanup-post";
  return null;
 }
 const first=init(1),todo=[{s:first,trace:[]}],seen=new Set([key(first)]),coverage=new Set();
 let transitions=0,changes=0;
 for(let i=0;i<todo.length;i++){
  const {s,trace}=todo[i];coverage.add(s.g+":"+s.phase);
  for(const a of actions){
   const n=step(s,a);transitions++;
   const violation=check(s,a,n);
   if(violation)return {mutant,violation,trace:[...trace,a],states:seen.size,transitions};
   const nk=key(n);if(nk!==key(s))changes++;
   if(!seen.has(nk)){seen.add(nk);todo.push({s:n,trace:[...trace,a]});}
  }
 }
 return {mutant,states:seen.size,transitions,changes,coverage:coverage.size,violation:null};
}
const modes=["ignore-epoch","ignore-owner","ignore-reserved","skip-reserve","late-commit","leak-reservation","reuse-abort","lifo"];
const baseline=exploreReservation(),controls=modes.map(exploreReservation);
const expected=["stale-epoch","producer-isolation","capacity","illegal-token-transition","late-operation","terminal-debt","illegal-token-transition","fifo"];
if(baseline.violation||baseline.states!==4632||baseline.transitions!==259392||baseline.changes!==7780||baseline.coverage!==6||controls.some((x,i)=>x.violation!==expected[i]))throw Error("reservation model expectation failed");
console.log(JSON.stringify({tier:"MODEL_ONLY",baseline,controls}));
