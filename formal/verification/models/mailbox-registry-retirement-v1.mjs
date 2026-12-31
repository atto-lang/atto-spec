// MODEL_ONLY: cancel-pending two-slot mailbox with external registry and three caller pins. Atomic abstract transitions; no actual pointer, weak memory or production refinement proof.
const explore = function explore(mut="none"){
// Two producer identities, two physical slots, three one-shot tickets, single consumer.
// Lookup and pin acquisition are atomic under a stable external registry.
const initial={registry:true,closed:false,freed:false,refs:[false,false,false],slots:[{p:0,t:0,o:-1},{p:0,t:0,o:-1}],next:1,order:[],del:[],can:[]};
const actions=[["close"],["unlink"],["free"],...Array.from({length:3},(_,i)=>[["lookup",i],["drop",i]]).flat()];
for(let i=0;i<2;i++){for(let o=0;o<2;o++)actions.push(["reserve",i,o]);for(let t=1;t<=3;t++)for(let o=0;o<2;o++)for(const op of ["publish","ack"])actions.push([op,i,o,t]);for(let t=1;t<=3;t++)for(const op of ["claim","finish"])actions.push([op,i,2,t]);}
function step(s,a){
 const [op,i,o,t]=a,x=s.slots[i],z=JSON.parse(JSON.stringify(s)),y=z.slots[i];
 if(op==="lookup"){if((!s.registry&&mut!=="late-lookup")||s.refs[i])return null;z.refs[i]=true;return z;}
 if(op==="drop"){if(!s.refs[i]||s.slots.some(v=>v.p===1&&v.o===i||v.p===4&&v.o===i||v.p===3&&i===2))return null;z.refs[i]=false;return z;}
 if(s.freed)return null;
 if(op==="close"){if(s.closed)return null;z.closed=true;for(const v of z.slots){if(v.p===1){v.p=mut==="drop-writer"?5:4;if(v.p===5)z.can.push(v.t);}else if(v.p===2){v.p=5;z.can.push(v.t);}}return z;}
 if(op==="unlink"){if(!s.closed||!s.registry)return null;z.registry=false;return z;}
 if(op==="free"){if(s.registry||!s.closed||s.slots.some(v=>v.p!==0)||(s.refs.some(Boolean)&&mut!=="free-pinned"))return null;z.freed=true;return z;}
 if(op==="reserve"){if(s.closed||!s.refs[o]||x.p!==0||s.next>3)return null;Object.assign(y,{p:1,t:z.next++,o});z.order.push(i);return z;}
 if(op==="publish"){if(!s.refs[o]||x.p!==1||x.o!==o||(x.t!==t&&mut!=="stale-ticket"))return null;y.p=2;return z;}
 if(op==="ack"){if(!s.refs[o]||x.p!==4||x.o!==o||x.t!==t)return null;y.p=5;z.can.push(t);return z;}
 if(op==="claim"){if(!s.refs[2]||x.p!==2||x.t!==t||s.slots.some(v=>v.p===3)||(s.order[0]!==i&&mut!=="skip-head"))return null;y.p=3;return z;}
 if(op==="finish"){if(!s.refs[2]||x.p!==3||x.t!==t)return null;y.p=5;z.del.push(t);return z;}
 return null;
}
actions.push(["recycle",0],["recycle",1]);
const raw=step;
function transition(s,a){if(a[0]!=="recycle")return raw(s,a);const i=a[1];if(s.freed||s.order[0]!==i||s.slots[i].p!==5)return null;const z=JSON.parse(JSON.stringify(s));z.order.shift();z.slots[i]={p:0,t:0,o:-1};return z;}
function check(s,a,z){
 if(a[0]==="lookup"&&!s.registry)return "lookup after unlink";
 if(a[0]==="publish"&&a[3]!==s.slots[a[1]].t)return "stale ticket";
 if(a[0]==="claim"&&s.order[0]!==a[1])return "FIFO";
 if(a[0]==="close"&&s.slots.some((v,i)=>v.p===1&&z.slots[i].p!==4))return "revocation before writer exit";
 if(z.freed&&(z.registry||z.refs.some(Boolean)||z.order.length))return "control block freed while reachable";
 if(z.slots.some(v=>(v.p===1||v.p===4)&&!z.refs[v.o]||v.p===3&&!z.refs[2]))return "unowned active access";
 const all=[...z.slots.filter(v=>v.p>=1&&v.p<=4).map(v=>v.t),...z.del,...z.can];
 if(all.length!==z.next-1||new Set(all).size!==all.length||all.some(t=>t<1||t>=z.next))return "settlement conservation";
 if(z.del.some((v,i)=>i&&v<=z.del[i-1]))return "FIFO delivery";
 return null;
}
const q=[{s:initial,trace:[]}],seen=new Set([JSON.stringify(initial)]);let edges=0,enabled=0,freed=0,unlinkedPinned=0;
for(let j=0;j<q.length;j++){const {s,trace}=q[j];freed+=Number(s.freed);unlinkedPinned+=Number(!s.registry&&s.refs.some(Boolean));for(const a of actions){edges++;const z=transition(s,a);if(!z)continue;enabled++;const bad=check(s,a,z);if(bad)return {bad,trace:[...trace,a],states:seen.size,edges};const k=JSON.stringify(z);if(!seen.has(k)){seen.add(k);q.push({s:z,trace:[...trace,a]});}}}
return {states:seen.size,edges,enabled,denied:edges-enabled,freed,unlinkedPinned};
};
const modes=["late-lookup","free-pinned","drop-writer","stale-ticket","skip-head"];
const baseline=explore(),mutants=modes.map(m=>({m,...explore(m)}));
if(baseline.bad||!baseline.freed||!baseline.unlinkedPinned||mutants.some(m=>!m.bad))throw Error(JSON.stringify({baseline,mutants}));
console.log(JSON.stringify({baseline,mutants}));
