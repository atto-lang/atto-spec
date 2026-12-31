// Bounded serialized two-actor authority reference. Shared profile allows either carrier; dedicated profile assigns one carrier to each actor.
// No native scheduling, weak-memory, fairness, hierarchy or compiled guest refinement claim.
function verify(){
 const key=JSON.stringify,copy=x=>JSON.parse(key(x)),check=(x,m)=>{if(!x)throw Error(m)};
 const fresh=(g=1)=>({g,closed:false,phase:0,serial:0,carrier:-1,entries:0});
 // phase 0 idle,1 ready,2 claimed,3 running,4 settled/discarded.
 const ops=[];
 for(let a=0;a<2;a++){
  for(const k of ["request","stop","restart"])ops.push({k,a});
  for(let c=0;c<2;c++){ops.push({k:"claim",a,c});for(let g=1;g<=2;g++)for(let n=1;n<=2;n++)for(const k of ["drop","start","exit"])ops.push({k,a,c,g,n});}
 }
 function explore(dedicated,mutant=""){
  const init=[fresh(),fresh()],todo=[init],seen=new Set([key(init)]);let transitions=0,denied=0;
  const coverage={parallelDistinct:0,carrierDenied:0,affinityDenied:0,stopLive:0,stopSibling:0,drop:0,exitClosed:0,restart:0,stale:0};
  for(let i=0;i<todo.length;i++)for(const op of ops){
   const s=todo[i],t=copy(s),a=op.a,p=s[a],q=t[a],other=s[1-a];let ok=false;
   const live=x=>x.phase===2||x.phase===3;
   const exact=live(p)&&p.carrier===op.c&&p.g===op.g&&p.serial===op.n;
   const valid=live(p)&&(p.carrier===op.c||mutant==="foreignCarrier")&&(p.g===op.g||mutant==="staleGeneration")&&p.serial===op.n;
   if(op.k==="request"&&!p.closed&&p.phase===0){q.phase=1;ok=true;}
   if(op.k==="claim"&&!p.closed&&p.phase===1&&p.serial<2){
    const affinity=!dedicated||op.c===a,free=!live(other)||other.carrier!==op.c;
    if(!affinity)coverage.affinityDenied++;
    if(!free)coverage.carrierDenied++;
    if((affinity||mutant==="affinity")&&(free||mutant==="doubleCarrier")){
     q.phase=2;q.carrier=op.c;q.serial++;ok=true;if(live(other))coverage.parallelDistinct++;
    }
   }
   if(op.k==="start"&&valid&&p.phase===2&&!p.closed){q.phase=3;q.entries++;ok=true;}
   if(op.k==="drop"&&valid&&p.phase===2){q.phase=p.closed?4:1;q.carrier=-1;ok=true;coverage.drop++;}
   if(op.k==="exit"&&valid&&p.phase===3){q.phase=4;q.carrier=-1;ok=true;if(p.closed)coverage.exitClosed++;}
   if(op.k==="stop"&&!p.closed){
    q.closed=true;if(p.phase===1)q.phase=4;if(live(p)){coverage.stopLive++;if(mutant==="earlyRelease"){q.phase=4;q.carrier=-1;}}
    if(live(other)){coverage.stopSibling++;if(mutant==="siblingStop")t[1-a].closed=true;}ok=true;
   }
   if(op.k==="restart"&&p.closed&&(!live(p)||mutant==="earlyRestart")&&p.g<2){t[a]=fresh(p.g+1);ok=true;coverage.restart++;}
   if(["start","drop","exit"].includes(op.k)&&live(p)&&!exact){coverage.stale++;check(!ok,"exact carrier receipt");}
   if(!ok){denied++;check(key(s)===key(t),"denial atomicity");}
   if(ok&&op.k==="stop"){check(key(t[1-a])===key(other),"sibling isolation");if(live(p))check(q.phase===p.phase&&q.carrier===p.carrier,"live turn retention");}
   if(ok&&op.k==="restart")check(!live(p),"quiescent restart");
   const held=t.filter(live);check(new Set(held.map(x=>x.carrier)).size===held.length,"exclusive carrier");
   for(let j=0;j<2;j++){const v=t[j];check(live(v)?v.carrier>=0&&v.carrier<2:v.carrier===-1,"carrier conservation");check(!dedicated||!live(v)||v.carrier===j,"dedicated affinity");check(v.entries<=1&& (v.phase!==3||v.entries===1),"at most one entry");check(!v.closed||v.phase!==1,"sealed ingress");}
   transitions++;const k=key(t);if(!seen.has(k)){seen.add(k);todo.push(t);check(todo.length<100000,"state budget");}
  }
  if(!mutant)for(const [k,v] of Object.entries(coverage)){if(k==="affinityDenied"&&!dedicated)continue;check(v>0,"uncovered "+k);}
  return {states:seen.size,transitions,denied,coverage};
 }
 const shared=explore(false),dedicated=explore(true),controls={};
 for(const [m,w,d] of [["doubleCarrier","exclusive carrier",false],["affinity","dedicated affinity",true],["foreignCarrier","exact carrier receipt",false],["staleGeneration","exact carrier receipt",false],["earlyRelease","live turn retention",false],["siblingStop","sibling isolation",false],["earlyRestart","quiescent restart",false]]){
  let got;try{explore(d,m)}catch(e){got=e.message}check(got===w,m+": "+got);controls[m]=got;
 }
 return {scope:"BOUNDED_TWO_ACTOR_SHARED_DEDICATED_CARRIER_REFERENCE",bounds:{actors:2,carriers:2,generations:2,claimsPerGeneration:2,workItemsPerGeneration:1},shared,dedicated,controls};
}
console.log(JSON.stringify(verify(),null,2));
