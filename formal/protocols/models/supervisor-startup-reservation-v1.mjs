// Bounded independent two-slot startup model; journal and cleanup-attempt conservation.
// Abstract setup phases, not real browser scheduling, termination success, or runtime refinement.
// Run: node models/supervisor-startup-reservation-v1.mjs
function startupAudit(){
 // Two reserved slots. Each startup phase can fail before its successor,
 // including registration refusal. Journal events persist after consumption.
 const phases=["idle","reserved","messageHandler","errorHandler","cloneHandler","timer","posted","ready","failed","done"];
 const events=[];for(let i=0;i<2;i++)for(const op of ["reserve","advance","fault","cancel","done","late"])events.push({i,op});events.push({op:"take"});
 const initial={slots:[{p:0,j:0,c:0},{p:0,j:0,c:0}],q:[],taken:[]};
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const terminal=p=>p===8||p===9;
 function step(s,e,m){
  let t=JSON.parse(JSON.stringify(s));let x=t.slots[e.i];
  const seal=(p,j)=>{x.p=p;x.j=j;x.c=1;t.q.push([e.i,j]);};
  if(e.op==="reserve"&&x.p===0)x.p=1;
  if(e.op==="advance"&&x.p>=1&&x.p<=6)x.p++;
  if((e.op==="fault"||e.op==="cancel")&&x.p>=1&&x.p<=7){
   if(m==="strandSetup"&&e.op==="fault"&&x.p<6)x.p=8;else seal(8,e.op==="fault"?1:2);
  }
  if(e.op==="done"&&x.p===7)seal(9,3);
  if(e.op==="late"&&terminal(x.p)&&m==="resurrect")x.p=7;
  if(e.op==="take"&&t.q.length){const n=t.q.shift();if(m!=="loseNotice")t.taken.push(n);}
  return t;
 }
 function check(s,e,t){
  for(let i=0;i<2;i++){
   const x=t.slots[i],old=s.slots[i],notices=[...t.q,...t.taken].filter(n=>n[0]===i);
   if(terminal(old.p)&&!eq(old,x))return "terminal immutability";
   if(terminal(x.p)){if(x.c!==1||!x.j||notices.length!==1||notices[0][1]!==x.j)return "reserved terminal conservation";}
   else if(x.c||x.j||notices.length)return "no premature terminal";
   if((e.op==="fault"||e.op==="cancel")&&e.i===i&&old.p>=1&&old.p<=7&&x.p!==8)return "fault settles reservation";
   if(e.i!==undefined&&e.i!==i&&!eq(old,x))return "slot isolation";
  }
  if(e.op==="take"&&s.q.length&&!eq(t.taken.at(-1),s.q[0]))return "FIFO consumption";
  return null;
 }
 function explore(m){
  const work=[{s:initial,trace:[]}],seen=new Set([JSON.stringify(initial)]);let edges=0,bad=0,first=null;
  for(let i=0;i<work.length;i++)for(const e of events){
   const {s,trace}=work[i],t=step(s,e,m);edges++;const v=check(s,e,t);
   if(v){bad++;if(!first)first={trace:[...trace,e],violation:v};continue;}
   const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);work.push({s:t,trace:[...trace,e]});}
  }
  return {states:seen.size,edges,bad,first};
 }
 const correct=explore("correct"),mutants=Object.fromEntries(["strandSetup","resurrect","loseNotice"].map(m=>[m,explore(m)]));if(correct.bad||Object.values(mutants).some(x=>!x.bad))throw Error("verification failed");
 return {correct,mutants};
}
console.log(JSON.stringify(startupAudit()));
