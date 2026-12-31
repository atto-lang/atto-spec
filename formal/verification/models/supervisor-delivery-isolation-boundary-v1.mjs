// Independent serial reference. Not a production runtime or memory-model proof.
// One child slot, foreign identity probes, two generations/tickets, capacity two.
function verify(){
 const A=(v,m)=>{if(!v)throw Error(m)};
 const initial=()=>({g:0,life:0,seq:0,push:0,pulled:0,lease:0,cancel:0,turn:0,pin:0});
 const modes=["push","pull","hybrid"],domains=["shared","isolated","untrusted"];
 const controls=["foreign-runtime","foreign-child","foreign-supervisor","stale-generation","wrong-mode","wrong-carrier","stale-ticket","early-cancel-refund","early-retire","reentrant","foreign-snapshot","mutable-share","early-restart"];
 function step(s,a,mode,domain,m=""){
  const t={...s},live=s.life===1,used=s.push+s.pulled+s.lease;
  const data=a.runtime===1&&a.child===1&&a.g===s.g;
  const authority=(a.runtime===1||m==="foreign-runtime")&&(a.child===1||m==="foreign-child")&&(a.g===s.g||m==="stale-generation");
  const control=authority&&(a.supervisor===1||m==="foreign-supervisor");
  const sameTicket=a.ticket===s.seq||m==="stale-ticket";
  switch(a.op){
   case "start": if(!control||(!(s.life===0)||s.g>=2)&&!(m==="early-restart"&&s.life===2&&s.g<2))return null;Object.assign(t,initial(),{g:s.g+1,life:1});break;
   case "push": if(!authority||!live||used>=2||mode==="pull"&&m!=="wrong-mode")return null;t.push++;break;
   case "pull": if(!authority||!live||used>=2||s.lease||s.seq>=2||mode==="push"&&m!=="wrong-mode")return null;t.lease=1;t.seq++;break;
   case "complete": if(!authority||!live||!s.lease||s.cancel||!sameTicket)return null;t.lease=0;t.pulled++;break;
   case "cancel": if(!control||!s.lease||s.cancel||!sameTicket)return null;t.cancel=1;if(m==="early-cancel-refund")t.lease=0;break;
   case "ack": if(!authority||!s.lease||!s.cancel||!sameTicket)return null;t.lease=0;t.cancel=0;break;
   case "dispatch": if(!authority||!live||s.turn&&m!=="reentrant"||a.carrier!==domain&&m!=="wrong-carrier"||(!s.push&&!s.pulled))return null;if(s.push)t.push--;else t.pulled--;t.turn=1;break;
   case "suspend": if(!authority||s.turn!==1)return null;t.turn=2;break;
   case "resume": if(!authority||s.turn!==2||a.carrier!==domain&&m!=="wrong-carrier")return null;t.turn=1;break;
   case "finish": if(!authority||s.turn!==1)return null;t.turn=0;break;
   case "pin": if(!authority||!live||s.turn!==1||domain!=="shared"||s.pin||a.snapshot!==1&&m!=="foreign-snapshot"||a.write&&m!=="mutable-share")return null;t.pin=1;break;
   case "unpin": if(!authority||!s.pin)return null;t.pin=0;break;
   case "stop": if(!control||!live)return null;t.life=2;t.push=0;t.pulled=0;if(s.lease)t.cancel=1;break;
   case "retire": if(!control||s.life!==2||(s.lease||s.turn||s.pin)&&m!=="early-retire")return null;t.life=0;break;
   default:throw Error("unknown op");
  }
  return t;
 }
 const ops=["start","push","pull","complete","cancel","ack","dispatch","suspend","resume","finish","pin","unpin","stop","retire"];
 function actions(s,d){const result=[];for(const op of ops){const a={op,runtime:1,child:1,g:s.g,supervisor:1,ticket:s.seq,carrier:d,snapshot:1,write:false};result.push(a,{...a,runtime:2},{...a,child:2},{...a,g:s.g===1?2:1});if(["start","cancel","stop","retire"].includes(op))result.push({...a,supervisor:2});if(["complete","cancel","ack"].includes(op))result.push({...a,ticket:s.seq===1?2:1});if(["dispatch","resume"].includes(op))for(const carrier of domains)if(carrier!==d)result.push({...a,carrier});if(op==="pin")result.push({...a,snapshot:2},{...a,write:true});}return result}
 function check(s,a,t,mode,domain){
  A(a.runtime===1&&a.child===1&&a.g===s.g,"exact actor identity");
  if(["start","cancel","stop","retire"].includes(a.op))A(a.supervisor===1,"supervisor authority");
  if(a.op==="start")A(s.life===0&&s.g<2&&t.g===s.g+1&&!s.lease&&!s.pin&&!s.turn,"restart after quiescence");
  if(a.op==="push")A(mode!=="pull","delivery mode");
  if(a.op==="pull")A(mode!=="push","delivery mode");
  if(["complete","ack","cancel"].includes(a.op))A(a.ticket===s.seq,"exact provider ticket");
  if(a.op==="cancel")A(t.lease===s.lease&&t.cancel===1,"cancellation retains provider debt");
  if(a.op==="stop")A(t.lease===s.lease&&t.pin===s.pin&&t.turn===s.turn,"stop retains physical obligations");
  if(a.op==="dispatch")A(!s.turn&&s.life===1,"nonreentrant turn");
  if(["dispatch","resume"].includes(a.op))A(a.carrier===domain,"carrier domain");
  if(a.op==="pin")A(domain==="shared"&&a.snapshot===1&&!a.write,"read-only local snapshot");
  if(a.op==="retire")A(!s.lease&&!s.turn&&!s.pin,"retirement quiescence");
  A(t.push+t.pulled+t.lease<=2&&t.push>=0&&t.pulled>=0,"credit bound");
  A(!t.cancel||t.lease,"cancel debt");
  A(t.life!==0||!t.lease&&!t.pin&&!t.turn&&!t.push&&!t.pulled,"retired clean");
  A(t.life===1||!t.push&&!t.pulled,"closed queue");
  A(!t.pin||domain==="shared","no isolated snapshot pin");
 }
 function explore(mode,domain,m=""){
  const q=[initial()],seen=new Set([JSON.stringify(q[0])]);let attempts=0,accepted=0,retirements=0,stale=0,cleanup=0;
  for(let i=0;i<q.length;i++){const s=q[i];for(const a of actions(s,domain)){attempts++;const t=step(s,a,mode,domain,m);if(!t){if(a.g!==s.g)stale++;continue}accepted++;check(s,a,t,mode,domain);if(a.op==="retire")retirements++;if(a.op==="ack"&&s.life===2)cleanup++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push(t)}A(q.length<100000,"exploration bound")}}
  return {mode,domain,states:seen.size,attempts,accepted,retirements,stale,cleanup};
 }
 const results=[];for(const mode of modes)for(const domain of domains)results.push(explore(mode,domain));
 const detected={};for(const m of controls){for(const mode of modes)for(const domain of domains){if(detected[m])continue;try{explore(mode,domain,m)}catch(e){A(e.message!=="exploration bound",e.message);detected[m]=e.message}}A(detected[m],"survived: "+m)}
 return {scope:"BOUNDED_SERIAL_SUPERVISOR_BOUNDARY_REFERENCE",results,totals:Object.fromEntries(["states","attempts","accepted","retirements","stale","cleanup"].map(k=>[k,results.reduce((n,x)=>n+x[k],0)])),detected};
}
console.log(JSON.stringify(verify(),null,2));
