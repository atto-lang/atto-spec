// Two actors with two already-held external owners each; abstract pin conservation.
// A successful completion may resume once only while live. Cancellation does not
// refund physical owner pins; retirement requires logical and physical settlement.
// No actual allocation, fairness, generation reuse or scheduler refinement claim.
import assert from 'node:assert/strict';
function exploreDebt(mutant="none"){
 const initial=()=>({phase:"live",owners:["held","held"],resumes:[0,0],notice:0});
 const root=[initial(),initial()], queue=[root], seen=new Set([JSON.stringify(root)]), violations=new Set();let edges=0,denied=0,sinks=0,cancelWithDebt=0,settleAfterCancel=0;
 const pins=a=>a.owners.filter(x=>x==="held").length;
 for(let i=0;i<queue.length;i++){
  const s=queue[i], next=[];
  const add=(j,event,f)=>{const n=JSON.parse(JSON.stringify(s));f(n[j]);next.push({j,event,n});};
  for(let j=0;j<2;j++){
   const a=s[j];
   if(a.phase==="retired"&&pins(a)!==0)violations.add("retired-with-debt");
   if(a.notice>0&&a.phase!=="retired")violations.add("early-control");
   if(a.notice>1)violations.add("duplicate-control");
   if(a.resumes.some(n=>n>1))violations.add("duplicate-resume");
   if(a.phase==="live"){add(j,"cancel",b=>{b.phase="cancelled";if(mutant==="refund-on-cancel")b.owners=b.owners.map(x=>x==="held"?"settled":x);});if(pins(a)>0)cancelWithDebt++;}
   for(let k=0;k<2;k++){
    if(a.owners[k]==="held"){
     add(j,"settle",b=>{b.owners[k]="settled";});
     if(a.phase!=="live")settleAfterCancel++;
    }
    if(a.owners[k]==="settled"&&(a.phase==="live"||mutant==="resume-after-cancel")&&(a.resumes[k]===0||mutant==="duplicate-resume"))
      add(j,"resume",b=>{b.resumes[k]++;});
    else denied++;
   }
   if(a.phase==="live"&&a.resumes.every(n=>n===1)&&pins(a)===0)add(j,"finish",b=>{b.phase="finished";});
   if((a.phase==="cancelled"||a.phase==="finished")&&(pins(a)===0||mutant==="early-retire"))add(j,"retire",b=>{b.phase="retired";});
   else if(a.phase==="cancelled"&&pins(a)>0)denied++;
   if((a.phase==="retired"||mutant==="early-control"&&a.phase==="cancelled")&&(a.notice===0||mutant==="duplicate-control"))add(j,"control",b=>{b.notice++;});
  }
  if(!next.length){sinks++;if(s.some(a=>a.phase!=="retired"||a.notice!==1||pins(a)))violations.add("unsettled-sink");}
  for(const {j,event,n} of next){
   edges++;const a=s[j],b=n[j];
   if(event==="cancel"&&pins(a)!==pins(b))violations.add("premature-refund");
   if(event==="resume"&&a.phase!=="live")violations.add("late-resume");
   if(event==="settle"&&pins(a)-pins(b)!==1)violations.add("settlement-count");
   if(event==="resume"&&b.resumes.some(x=>x>1))violations.add("duplicate-resume");
   if(b.notice>1)violations.add("duplicate-control");
   if(b.resumes.some(x=>x>1)||b.notice>1)continue;
   const k=JSON.stringify(n);if(!seen.has(k)){seen.add(k);queue.push(n);}
  }
 }
 return {mutant,states:seen.size,edges,denied,sinks,cancelWithDebt,settleAfterCancel,violations:[...violations].sort()};
}
const good=exploreDebt();assert.deepEqual(good.violations,[]);assert.ok(good.cancelWithDebt>0&&good.settleAfterCancel>0&&good.sinks>0);console.log(JSON.stringify(good));
for(const [m,v] of [['refund-on-cancel','premature-refund'],['resume-after-cancel','late-resume'],['early-retire','retired-with-debt'],['early-control','early-control'],['duplicate-resume','duplicate-resume'],['duplicate-control','duplicate-control']]){const r=exploreDebt(m);assert.ok(r.violations.includes(v),m);console.log(JSON.stringify(r));}
