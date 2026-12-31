// MODEL_ONLY: two non-reused worker reservations, atomic abstract events.
// Slot phase: 0 unused, 1 reserved, 2 started, 3 returned, 4 quarantined, 5 settled.
// Logical cancellation and physical settlement are separate; sticky quarantine is conservative.
// Not a proof of OS thread creation, Rust refinement, weak memory, or liveness.
function explore(mode="correct"){
const initial={sealed:false,drained:false,slots:[{p:0,l:0},{p:0,l:0}]};
const events=["seal","drain",...Array.from({length:2},(_,i)=>["reserve","start","nonstart","cancel","return","join","abandon"].map(op=>`${op}:${i}`)).flat()];
const q=[initial],seen=new Set([JSON.stringify(initial)]);let accepted=0,denied=0;
const debt=s=>s.slots.filter(x=>x.p>=1&&x.p<=4).length;
const logic=s=>s.slots.reduce((n,x)=>n+x.l,0);
const sticky=s=>s.slots.some(x=>x.p===4);
for(let j=0;j<q.length;j++)for(const event of events){
 const s=q[j],t=JSON.parse(JSON.stringify(s)),[op,raw]=event.split(":"),i=Number(raw),x=t.slots[i];let ok=false;
 switch(op){
 case "seal":if(!s.sealed){t.sealed=true;ok=true;}break;
 case "drain":if(s.sealed&&!s.drained&&logic(s)===0&&(debt(s)===0||(mode==="ignore-quarantine"&&s.slots.every(a=>a.p===0||a.p===4||a.p===5)))){t.drained=true;ok=true;}break;
 case "reserve":if(!s.sealed&&x.p===0){x.p=1;x.l=1;ok=true;}break;
 case "start":if(x.p===1){x.p=2;ok=true;}break;
 case "nonstart":if(x.p===1||(mode==="nonstart-after-start"&&x.p===2)){x.l=0;x.p=sticky(s)&&mode!=="refund-sticky-peer"?4:5;ok=true;}break;
 case "cancel":if(x.l===1){x.l=0;if(mode==="cancel-refunds")x.p=5;ok=true;}break;
 case "return":if(x.p===2){x.p=3;ok=true;}break;
 case "join":if(x.p===3||(mode==="join-before-return"&&x.p===2)){x.l=0;x.p=sticky(s)?4:5;ok=true;}break;
 case "abandon":if(x.p===1||x.p===2||x.p===3){x.p=4;x.l=0;ok=true;}break;
 }
 if(!ok){denied++;continue;}accepted++;
 const a=s.slots[i],b=t.slots[i];
 const bad=(t.drained&&(!t.sealed||debt(t)!==0||logic(t)!==0))?"early drain":
 s.drained&&JSON.stringify(t)!==JSON.stringify(s)?"retirement not absorbing":
 sticky(s)&&!sticky(t)?"quarantine lost":
 op==="cancel"&&debt(t)!==debt(s)?"cancel refunded physical receipt":
 op==="nonstart"&&a.p!==1?"nonstart acknowledged after start":
 op==="join"&&a.p!==3?"join before return":
 sticky(s)&&["nonstart","join"].includes(op)&&b.p!==4?"sticky peer bypass":
 null;
 if(bad)return {mode,bad,event,state:s};
 const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push(t);}
}
return {mode,states:q.length,accepted,denied};
}
const result=["correct","ignore-quarantine","nonstart-after-start","refund-sticky-peer","cancel-refunds","join-before-return"].map(explore);
console.log(JSON.stringify(result,null,2));
if(result[0].states!==166||result[0].accepted!==715||result[0].denied!==1941||result.slice(1).some(x=>!x.bad))throw Error("model regression");
