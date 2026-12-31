// Serialized bounded physical turn authority; one actor, competing carriers, no scheduler or memory-model refinement.
// A claim is distinct from callback entry. Stop retains claimed/running authority until drop/exit.
function verify(){
 const key=JSON.stringify,copy=x=>JSON.parse(key(x)),check=(x,m)=>{if(!x)throw Error(m)};
 const initial=(g=1)=>({g,closed:false,issued:0,ready:0,done:0,discard:0,serial:0,turns:[null,null]});
 const ops=[{k:"stop"},{k:"restart"}];
 for(let w=0;w<2;w++){ops.push({k:"request",w});for(let c=0;c<2;c++)ops.push({k:"claim",w,c});}
 for(let c=0;c<2;c++)for(let g=1;g<=2;g++)for(let n=1;n<=3;n++)for(const k of ["start","drop","finish"])ops.push({k,c,g,n});
 function run(mutant=""){
  const init=initial(),todo=[init],seen=new Set([key(init)]);let transitions=0,denials=0;
  const coverage={claim:0,abandon:0,abandonStopped:0,start:0,finishStopped:0,stopRunning:0,stopClaimed:0,restart:0,stale:0,competing:0};
  for(let at=0;at<todo.length;at++)for(const a of ops){
   const s=todo[at];let t=copy(s),ok=false;const bit=1<<(a.w??0),count=s.turns.filter(Boolean).length;
   const old=s.turns[a.c??0],exact=old&&old.g===a.g&&old.n===a.n;
   const valid=old&&(old.g===a.g||mutant==="ignoreGeneration")&&(old.n===a.n||mutant==="ignoreSerial");
   if(a.k==="request"&&!s.closed&&!(s.issued&bit)){t.issued|=bit;t.ready|=bit;ok=true;}
   if(a.k==="claim"&&!s.closed&&(s.ready&bit)&&!old&&s.serial<3){
    if(count)coverage.competing++;
    if(!count||mutant==="parallelTurn"){t.ready&=~bit;t.serial++;t.turns[a.c]={g:s.g,n:t.serial,w:a.w,phase:1};ok=true;coverage.claim++;}
   }
   if(a.k==="start"&&valid&&old.phase===1&&!s.closed){t.turns[a.c].phase=2;ok=true;coverage.start++;}
   if(a.k==="drop"&&valid&&old.phase===1){
    t.turns[a.c]=null;
    if(s.closed){t.discard|=1<<old.w;coverage.abandonStopped++;}
    else{if(mutant!=="lostDrop")t.ready|=1<<old.w;coverage.abandon++;}
    ok=true;
   }
   if(a.k==="finish"&&valid&&old.phase===2){t.turns[a.c]=null;t.done|=1<<old.w;ok=true;if(s.closed)coverage.finishStopped++;}
   if(a.k==="stop"&&!s.closed){
    t.closed=true;t.discard|=t.ready;t.ready=0;
    for(let c=0;c<2;c++)if(s.turns[c]){
     if(s.turns[c].phase===2){coverage.stopRunning++;if(mutant==="earlyStop"){t.discard|=1<<s.turns[c].w;t.turns[c]=null;}}
     else coverage.stopClaimed++;
    }ok=true;
   }
   if(a.k==="restart"&&s.closed&&(!count||mutant==="earlyRestart")&&s.g<2){t=initial(s.g+1);ok=true;coverage.restart++;}
   if(["start","drop","finish"].includes(a.k)&&old&&!exact){coverage.stale++;check(!ok,"exact dispatch receipt");}
   if(!ok){denials++;check(key(s)===key(t),"denial atomicity");}
   if(ok&&a.k==="restart")check(count===0,"quiescent restart");
   if(ok&&a.k==="stop")check(key(s.turns)===key(t.turns),"physical turn retention");
   if(ok&&a.k==="start")check(old.phase===1&&!(s.done&(1<<old.w)),"exclusive entry");
   const turns=t.turns.filter(Boolean);check(turns.length<=1,"physical nonreentrancy");
   let occupied=0;for(const v of turns){check(v.g===t.g&&v.n===t.serial,"live receipt identity");occupied|=1<<v.w;}
   const masks=[t.ready,t.done,t.discard,occupied];let union=0;
   for(const m of masks){check(!(union&m),"exclusive work phase");union|=m;}
   check(union===t.issued,"work conservation");
   check(!t.closed||!t.ready,"closed ingress");
   transitions++;const k=key(t);if(!seen.has(k)){seen.add(k);todo.push(t);check(todo.length<100000,"state budget");}
  }
  if(!mutant)for(const [k,v] of Object.entries(coverage))check(v>0,"uncovered "+k);
  return {states:seen.size,transitions,denials,coverage};
 }
 const positive=run(),controls={};
 for(const [m,w] of [["parallelTurn","physical nonreentrancy"],["ignoreGeneration","exact dispatch receipt"],["ignoreSerial","exact dispatch receipt"],["lostDrop","work conservation"],["earlyStop","physical turn retention"],["earlyRestart","quiescent restart"]]){
  let got;try{run(m)}catch(e){got=e.message}check(got===w,m+": "+got);controls[m]=got;
 }
 return {scope:"BOUNDED_PHYSICAL_ACTOR_TURN_CARRIER_REFERENCE",bounds:{actors:1,carriers:2,workItemsPerGeneration:2,generations:2,claimsPerGeneration:3},positive,controls};
}
console.log(JSON.stringify(verify(),null,2));
