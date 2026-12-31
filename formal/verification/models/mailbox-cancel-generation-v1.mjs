// Bounded abstract model; no actual runtime or compiler execution.
function explore(mutant="none"){
 const cap=2, maxGen=3, ids=[0,1,2];
 const initial={g:1,p:"active",q:[],accepted:[],delivered:[],dropped:[]};
 const actions=[];for(let g=1;g<=maxGen;g++){for(const id of ids)actions.push({kind:"send",g,id});for(const kind of ["dispatch","cancel","cleanup","restart"])actions.push({kind,g});}
 const clone=s=>JSON.parse(JSON.stringify(s));
 const key=s=>JSON.stringify(s);
 function step(s,a){
  let n=clone(s);
  if(a.g!==s.g&&mutant!=="no-generation")return n;
  switch(a.kind){
   case "send":
    if((s.p==="active"||mutant==="late-send")&&s.q.length<cap&&(!s.accepted.includes(a.id)||mutant==="duplicate-send")){n.q.push(a.id);n.accepted.push(a.id);}break;
   case "dispatch":
    if(s.p==="active"&&s.q.length){let id=mutant==="lifo"?n.q.pop():n.q.shift();n.delivered.push(id);}break;
   case "cancel":if(s.p==="active")n.p="cancelling";break;
   case "cleanup":if(s.p==="cancelling"){n.p="terminal";if(mutant!=="lost-drop")n.dropped.push(...n.q);n.q=[];}break;
   case "restart":if(s.p==="terminal"&&s.g<maxGen)n={...clone(initial),g:s.g+1};break;
  }return n;
 }
 function violation(s,a,n){
  const same=key(s)===key(n);
  if(a.g!==s.g&&!same)return "stale-generation";
  if(n.q.length>cap)return "capacity";
  if(new Set(n.accepted).size!==n.accepted.length)return "duplicate-admission";
  const accounted=[...n.delivered,...n.dropped,...n.q];
  if(new Set(accounted).size!==accounted.length||accounted.length!==n.accepted.length||!accounted.every(id=>n.accepted.includes(id)))return "conservation";
  if(n.delivered.some((id,i)=>id!==n.accepted[i]))return "fifo";
  if(n.p==="terminal"&&n.q.length)return "terminal-pending";
  if(s.p!=="active"&&a.kind==="send"&&!same)return "late-admission";
  if(s.p!=="active"&&a.kind==="dispatch"&&!same)return "late-dispatch";
  if(n.g!==s.g&&(s.p!=="terminal"||n.g!==s.g+1||n.p!=="active"||n.accepted.length))return "restart-fence";
  if(n.g===s.g&&["active","cancelling","terminal"].indexOf(n.p)<["active","cancelling","terminal"].indexOf(s.p))return "phase-regression";
  if(a.g===s.g&&a.kind==="cleanup"&&s.p==="cancelling"&&(n.p!=="terminal"||n.q.length||n.dropped.length!==s.dropped.length+s.q.length))return "cleanup-postcondition";
  return null;
 }
 const queue=[{s:initial,trace:[]}],seen=new Set([key(initial)]);let transitions=0,changed=0;const phases=new Set();
 for(let i=0;i<queue.length;i++){const {s,trace}=queue[i];phases.add(s.g+":"+s.p);
  for(const a of actions){const n=step(s,a);transitions++;const bad=violation(s,a,n);if(bad)return {mutant,violation:bad,trace:[...trace,a],states:seen.size,transitions};if(key(s)!==key(n))changed++;if(!seen.has(key(n))){seen.add(key(n));queue.push({s:n,trace:[...trace,a]});}}
 }
 return {mutant,states:seen.size,transitions,changed,phases:phases.size,violation:null};
}
const baseline=explore();
const controls=["no-generation","late-send","duplicate-send","lost-drop","lifo"].map(explore);
if(baseline.violation||baseline.states!==387||baseline.transitions!==8127||baseline.phases!==9||controls.some(x=>!x.violation))throw Error("model expectation failed");
console.log(JSON.stringify({tier:"MODEL_ONLY",baseline,controls}));
