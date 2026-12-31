// Bounded cancellation graph contract, MODEL_ONLY.
// Three endpoints, three single-use links; actions are atomic.
// Retirement prevents new registration and removes all live incident links.
// Previously queued notification survives close/retire and can dispatch once.
// Cancellation of an active source queues its live outgoing links;
// registration against an already-cancelled active source queues immediately.
// This is not a refinement proof for any compiler/runtime implementation.
const edges = [[0,1],[0,2],[1,2]];
const initial = {ret:0,can:0, links:edges.map(()=>({phase:0,left:0,right:0,queued:0,delivered:0}))};
const bit=(m,i)=>Boolean(m&(1<<i));
const clone=s=>JSON.parse(JSON.stringify(s));
const key=s=>JSON.stringify(s);
const actions=[...Array.from({length:3},(_,i)=>['cancel',i]),...Array.from({length:3},(_,i)=>['retire',i]),...edges.flatMap((_,i)=>[['admit',i],['close',i],['dispatch',i]])];
function step(s,[kind,i],mutant='none'){
  const n=clone(s);
  function unlink(e,phase){
    e.phase=phase;e.left=0;if(mutant!=='one-sided-unlink')e.right=0;
  }
  function enqueue(e){unlink(e,3);e.queued++;}
  if(kind==='retire'){
    n.ret|=1<<i;
    for(let j=0;j<edges.length;j++)if(edges[j].includes(i)&&n.links[j].phase===1)unlink(n.links[j],2);
  }else if(kind==='cancel'){
    if(!bit(n.ret,i)){
      n.can|=1<<i;
      for(let j=0;j<edges.length;j++)if(edges[j][0]===i&&n.links[j].phase===1)enqueue(n.links[j]);
    }
  }else{
    const [a,b]=edges[i],e=n.links[i];
    if(kind==='admit'&&e.phase===0&&(mutant==='admit-retired'||(!bit(n.ret,a)&&!bit(n.ret,b)))){
      if(bit(n.can,a)&&mutant!=='miss-late-cancel')enqueue(e);else{e.phase=1;e.left=e.right=1;}
    }
    if(kind==='close'&&e.phase===1)unlink(e,2);
    if(kind==='close'&&e.phase===3&&mutant==='drop-queued')e.phase=2;
    if(kind==='dispatch'&&(e.phase===3||(mutant==='double-dispatch'&&e.phase===4))){e.phase=4;e.delivered++;}
  }
  return n;
}
function violation(s){
  for(let i=0;i<edges.length;i++){
    const [a,b]=edges[i],e=s.links[i],live=e.phase===1;
    if(e.left!==Number(live)||e.right!==Number(live))return 'bilateral-membership';
    if(live&&(bit(s.ret,a)||bit(s.ret,b)))return 'retired-endpoint';
    if(live&&bit(s.can,a))return 'late-cancellation';
    if(e.queued!==Number(e.phase===3||e.phase===4))return 'queued-notification-conservation';
    if(e.delivered!==Number(e.phase===4)||e.delivered>e.queued)return 'exactly-once-dispatch';
  }
  return null;
}
function explore(mutant){
  const seen=new Set([key(initial)]),queue=[{s:initial,trace:[]}];let transitions=0;
  const phases=new Set();let sawImmediate=false,sawQueuedRetirement=false;
  for(let at=0;at<queue.length;at++){
    const {s,trace}=queue[at];
    for(const a of actions){
      const n=step(s,a,mutant);transitions++;
      for(const e of n.links)phases.add(e.phase);
      if(a[0]==='admit'&&s.links[a[1]].phase===0&&bit(s.can,edges[a[1]][0])&&n.links[a[1]].phase===3)sawImmediate=true;
      if(a[0]==='retire'&&n.links.some((e,j)=>edges[j].includes(a[1])&&e.phase===3))sawQueuedRetirement=true;
      const why=violation(n);
      if(why)return {states:seen.size,transitions,why,witness:[...trace,a]};
      const k=key(n);if(!seen.has(k)){seen.add(k);queue.push({s:n,trace:[...trace,a]});}
    }
  }
  if(phases.size!==5||!sawImmediate||!sawQueuedRetirement)throw Error('vacuous reachability');
  return {states:seen.size,transitions,phases:phases.size,sawImmediate,sawQueuedRetirement};
}
const baseline=explore('none');
if(baseline.why)throw Error(JSON.stringify(baseline));
const expected={'one-sided-unlink':'bilateral-membership','admit-retired':'retired-endpoint','miss-late-cancel':'late-cancellation','drop-queued':'queued-notification-conservation','double-dispatch':'exactly-once-dispatch'};
const mutants={};
for(const [m,why] of Object.entries(expected)){
  const r=explore(m);if(r.why!==why)throw Error(m+' '+JSON.stringify(r));mutants[m]=r;
}
console.log(JSON.stringify({scope:'MODEL_ONLY',baseline,mutants}));
