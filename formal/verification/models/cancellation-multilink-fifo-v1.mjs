// Bounded abstract reference, not production runtime refinement.
function runFifoModel(){
  // MODEL_ONLY: one abstract drain lane, three single-use links.
  // 0 has two outgoing links; 0 -> 1 -> 0 is a cycle.
  // Close/retire include completed cleanup; release is explicit.
  const edges=[[0,1],[0,2],[1,0]],F=0,R=1,P=2,X=3,C=4,D=5;
  const bit=(m,i)=>!!(m&(1<<i)),equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const init={ret:0,can:0,bar:0,phase:[F,F,F],reg:[],q:[],inflight:-1,invoked:[0,0,0]};
  const actions=[...edges.flatMap((_,i)=>[["admit",i],["close",i],["invoke",i]]),...[0,1,2].flatMap(i=>[["cancel",i],["release",i],["retire",i]]),["capture",-1]];
  function step(s,[op,i],m){
    const n={...s,phase:[...s.phase],reg:[...s.reg],q:[...s.q],invoked:[...s.invoked]};
    const close=j=>{n.phase[j]=X;n.reg=n.reg.filter(k=>k!==j)};
    const queue=j=>{n.phase[j]=P;n.reg=n.reg.filter(k=>k!==j);n.q.push(j)};
    const cancel=j=>{if(!bit(n.ret,j)||m==="revive-target")n.can|=1<<j};
    if(op==="admit"&&s.phase[i]===F&&!bit(s.ret,edges[i][0])&&!bit(s.ret,edges[i][1])){
      if(bit(s.bar,edges[i][0]))queue(i);else{n.phase[i]=R;n.reg.push(i)}
    }else if(op==="close"&&(s.phase[i]===R||s.phase[i]===P&&m!=="ignore-pending-close"||s.phase[i]===C&&m==="revoke-captured"))close(i);
    else if(op==="cancel"&&!bit(s.ret,i)){
      cancel(i);if(m==="premature-enqueue"&&!bit(s.bar,i))for(const j of s.reg.filter(j=>edges[j][0]===i))queue(j);
    }else if(op==="release"&&bit(s.can,i)&&!bit(s.bar,i)){
      n.bar|=1<<i;const batch=s.reg.filter(j=>edges[j][0]===i);if(m==="reverse-batch")batch.reverse();for(const j of batch)queue(j);
    }else if(op==="retire"){
      n.ret|=1<<i;
      for(let j=0;j<edges.length;j++){
        const [a,b]=edges[j],p=s.phase[j];
        if((p===R||p===P)&&b===i||p===R&&a===i&&(!bit(s.can,i)||m==="drop-prebarrier"))close(j);
      }
    }else if(op==="capture"&&s.inflight===-1&&s.q.length){
      const j=m==="lifo-capture"?n.q.pop():n.q.shift();
      if(s.phase[j]===P||m==="capture-tombstone"){n.phase[j]=C;n.inflight=j}
    }else if(op==="invoke"&&(s.inflight===i&&s.phase[i]===C||m==="duplicate-invoke"&&s.phase[i]===D)){
      n.phase[i]=D;n.inflight=-1;n.invoked[i]++;cancel(edges[i][1]);
    }
    return n;
  }
  function violation(s,[op,i],n){
    if(n.phase.some((p,j)=>n.invoked[j]!==Number(p===D)))return "at-most-once";
    if(n.phase.filter(p=>p===C).length!==Number(n.inflight!==-1)||n.inflight!==-1&&n.phase[n.inflight]!==C)return "capture-conservation";
    if(!equal([...new Set(n.reg)].sort(),n.phase.flatMap((p,j)=>p===R?[j]:[])))return "registration-membership";
    if(new Set(n.q).size!==n.q.length||n.q.some(j=>![P,X].includes(n.phase[j]))||n.phase.some((p,j)=>p===P&&!n.q.includes(j)))return "queue-membership";
    if(n.phase.some((p,j)=>p===P&&!bit(n.bar,edges[j][0])))return "revocation-barrier";
    if(op==="release"&&bit(s.can,i)&&!bit(s.bar,i)&&!equal(n.q,[...s.q,...s.reg.filter(j=>edges[j][0]===i)]))return "registration-order";
    if(op==="capture"&&s.inflight===-1&&s.q.length){
      if(!equal(n.q,s.q.slice(1)))return "fifo-order";
      if(s.phase[s.q[0]]===X&&n.inflight!==-1)return "closed-tombstone";
    }
    if(op==="close"&&s.phase[i]===P&&n.phase[i]!==X)return "revocable-pending";
    if(op==="retire"&&s.phase.some((p,j)=>p===R&&edges[j][0]===i&&edges[j][1]!==i&&bit(s.can,i)&&!bit(s.bar,i)&&n.phase[j]!==R))return "prebarrier-observer";
    if((n.can&s.can)!==s.can||((n.can&~s.can)&s.ret)!==0)return "retired-target";
    return null;
  }
  function explore(m){
    const key=s=>JSON.stringify(s),nodes=[{s:init,parent:-1,a:null}],seen=new Set([key(init)]),witnesses={};let transitions=0;
    function trace(at,a){const out=[a];while(nodes[at].parent!==-1){out.push(nodes[at].a);at=nodes[at].parent}return out.reverse()}
    for(let at=0;at<nodes.length;at++){
      const s=nodes[at].s;
      for(const a of actions){
        const n=step(s,a,m);transitions++;
        const why=violation(s,a,n);if(why)return {states:nodes.length,transitions,why,witness:trace(at,a)};
        const [op,i]=a,release=op==="release"&&bit(s.can,i)&&!bit(s.bar,i)&&bit(n.bar,i);
        const rec=(k,ok)=>{if(ok&&!witnesses[k])witnesses[k]=trace(at,a)};
        rec("twoOutgoingQueued",release&&i===0&&s.reg.filter(j=>edges[j][0]===0).length===2&&n.q.length===s.q.length+2);
        rec("reverseRegistrationOrder",release&&i===0&&equal(s.reg.filter(j=>edges[j][0]===0),[1,0])&&equal(n.q,[...s.q,1,0]));
        rec("skipClosedHead",op==="capture"&&s.inflight===-1&&s.q.length>0&&s.phase[s.q[0]]===X&&n.inflight===-1&&n.q.length===s.q.length-1);
        rec("cycleCompletes",n.phase[0]===D&&n.phase[2]===D&&bit(n.can,0)&&bit(n.can,1));
        rec("retiredAfterCapture",op==="invoke"&&s.inflight===i&&bit(s.ret,edges[i][1])&&!bit(s.can,edges[i][1])&&!bit(n.can,edges[i][1])&&n.invoked[i]===1);
        rec("closeAfterCapture",op==="close"&&s.phase[i]===C&&n.phase[i]===C);
        rec("preservedPrebarrier",release&&bit(s.ret,i)&&s.reg.some(j=>edges[j][0]===i&&n.phase[j]===P));
        rec("lateAdmission",op==="admit"&&s.phase[i]===F&&bit(s.bar,edges[i][0])&&n.phase[i]===P);
        const k=key(n);if(!seen.has(k)){seen.add(k);nodes.push({s:n,parent:at,a})}
      }
    }
    if(Object.keys(witnesses).length!==8)throw Error("vacuity "+JSON.stringify(witnesses));
    return {states:nodes.length,transitions,witnesses};
  }
  const baseline=explore("none");if(baseline.why)throw Error(JSON.stringify(baseline));
  const expected={"reverse-batch":"registration-order","lifo-capture":"fifo-order","ignore-pending-close":"revocable-pending","revoke-captured":"capture-conservation","premature-enqueue":"revocation-barrier","capture-tombstone":"closed-tombstone","drop-prebarrier":"prebarrier-observer","revive-target":"retired-target","duplicate-invoke":"at-most-once"};
  const mutants={};for(const [m,why] of Object.entries(expected)){const r=explore(m);if(r.why!==why)throw Error(m+" "+JSON.stringify(r));mutants[m]=r}
  return {scope:"MODEL_ONLY_SINGLE_FIFO_LANE",baseline,mutants};
}
console.log(JSON.stringify(runFifoModel()));
