// Serialized bounded reference: two independent actors may run on different carriers, never share a live carrier.
// No physical scheduler, memory-order or actor-code refinement claim.
function verify(){
 const key=JSON.stringify,clone=x=>JSON.parse(key(x)),check=(v,m)=>{if(!v)throw Error(m)};
 const fresh=g=>({g,seq:0,closed:false,phase:0,carrier:-1});
 const ops=[];for(let a=0;a<2;a++){for(const k of ["request","stop","restart"])ops.push({k,a});for(let c=0;c<2;c++){ops.push({k:"claim",a,c});for(let g=1;g<=2;g++)for(let seq=1;seq<=2;seq++)for(const k of ["start","drop","finish"])ops.push({k,a,c,g,seq});}}
 function run(mutant=""){
  const init=[fresh(1),fresh(1)],todo=[init],seen=new Set([key(init)]);let transitions=0,denied=0;
  const cover={parallel:0,carrierDenied:0,stopSiblingRunning:0,stopRunning:0,stopClaimed:0,abandon:0,finishStopped:0,restart:0,stale:0};
  for(let n=0;n<todo.length;n++)for(const op of ops){
   const s=todo[n],t=clone(s),a=s[op.a],b=t[op.a],other=s[1-op.a],owned=a.phase===2||a.phase===3;
   let ok=false;
   const exact=owned&&a.carrier===op.c&&a.g===op.g&&a.seq===op.seq;
   const valid=owned&&(a.carrier===op.c||mutant==="foreignCarrier")&&(a.g===op.g||mutant==="staleGeneration")&&(a.seq===op.seq||mutant==="staleSerial");
   if(op.k==="request"&&!a.closed&&a.phase===0){b.phase=1;ok=true;}
   if(op.k==="claim"&&!a.closed&&a.phase===1&&a.seq<2){
    const busy=s.some(x=>x.carrier===op.c);if(busy)cover.carrierDenied++;
    if(!busy||mutant==="doubleCarrier"){b.phase=2;b.carrier=op.c;b.seq++;ok=true;}
   }
   if(op.k==="start"&&valid&&a.phase===2&&!a.closed){b.phase=3;ok=true;}
   if(op.k==="drop"&&valid&&a.phase===2){b.phase=a.closed?4:1;b.carrier=-1;cover.abandon++;ok=true;}
   if(op.k==="finish"&&valid&&a.phase===3){b.phase=4;b.carrier=-1;if(a.closed)cover.finishStopped++;ok=true;}
   if(op.k==="stop"&&!a.closed){b.closed=true;if(a.phase===1)b.phase=4;
    if(a.phase===3){cover.stopRunning++;if(mutant==="earlyRefund"){b.phase=4;b.carrier=-1;}}
    if(a.phase===2)cover.stopClaimed++;if(other.phase===3)cover.stopSiblingRunning++;
    if(mutant==="sealSibling")t[1-op.a].closed=true;ok=true;}
   if(op.k==="restart"&&a.closed&&(!owned||mutant==="earlyRestart")&&a.g<2){t[op.a]=fresh(a.g+1);ok=true;cover.restart++;}
   if(["start","drop","finish"].includes(op.k)&&owned&&!exact){cover.stale++;check(!ok,"exact carrier receipt");}
   if(!ok){denied++;check(key(s)===key(t),"denial atomicity");}
   check(key(t[1-op.a])===key(other),"sibling isolation");
   if(ok&&op.k==="stop"&&owned)check(b.phase===a.phase&&b.carrier===a.carrier,"physical retention");
   if(ok&&op.k==="restart")check(!owned,"quiescent restart");
   const live=t.filter(x=>x.phase===2||x.phase===3);
   check(new Set(live.map(x=>x.carrier)).size===live.length,"carrier exclusivity");
   check(t.every(x=>((x.phase===2||x.phase===3)===(x.carrier>=0))&&(!x.closed||x.phase!==1)),"phase ownership");
   if(t.every(x=>x.phase===3))cover.parallel++;
   transitions++;const k=key(t);if(!seen.has(k)){seen.add(k);todo.push(t);check(todo.length<100000,"state budget");}
  }
  if(!mutant)for(const [k,v] of Object.entries(cover))check(v>0,"uncovered "+k);
  return {states:seen.size,transitions,denied,cover};
 }
 const positive=run(),controls={};
 for(const [m,w] of [["foreignCarrier","exact carrier receipt"],["staleGeneration","exact carrier receipt"],["staleSerial","exact carrier receipt"],["doubleCarrier","carrier exclusivity"],["sealSibling","sibling isolation"],["earlyRefund","physical retention"],["earlyRestart","quiescent restart"]]){
  let got;try{run(m)}catch(e){got=e.message}check(got===w,m+": "+got);controls[m]=got;
 }
 return {scope:"BOUNDED_SHARED_CARRIER_ACTOR_ISOLATION",bounds:{actors:2,carriers:2,generations:2,claimsPerGeneration:2,workPerGeneration:1},positive,controls};
}
console.log(JSON.stringify(verify(),null,2));
