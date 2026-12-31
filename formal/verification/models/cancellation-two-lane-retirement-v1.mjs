// Bounded abstract model; not production concurrency or liveness proof.
function verify(){
  // MODEL_ONLY: two single-use links into one target, two abstract drain lanes.
  // Source decisions and barrier releases are abstracted into enqueue.
  // Target retirement marks first, then closes each retained link separately.
  const F=0,R=1,P=2,C=3,D=4,X=5;
  const initial={retired:false,reason:0,phase:[F,F],lane:[-1,-1],members:[false,false],cleanup:0,q:[[],[]],inflight:[-1,-1],calls:[0,0]};
  const bit=(m,i)=>Boolean(m&(1<<i)),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const acts=[["retire",-1,-1],...Array.from({length:2},(_,i)=>[["admit",i,-1],["close",i,-1],["cleanup",i,-1],["enqueue",i,0],["enqueue",i,1],["capture",-1,i],["invoke",-1,i]]).flat()];
  function step(s,[a,i,l],m){
    const n={...s,phase:[...s.phase],lane:[...s.lane],members:[...s.members],q:s.q.map(q=>[...q]),inflight:[...s.inflight],calls:[...s.calls]};
    const close=j=>{n.phase[j]=X;n.members[j]=false;n.cleanup&=~(1<<j)};
    if(a==="admit"&&s.phase[i]===F&&(!s.retired||m==="admit-retired")){n.phase[i]=R;n.members[i]=true;}
    if(a==="enqueue"&&s.phase[i]===R){n.phase[i]=P;n.lane[i]=l;n.q[l].push(i);}
    if(a==="retire"&&!s.retired){n.retired=true;n.cleanup=s.members.reduce((mask,v,j)=>mask|(v?1<<j:0),0);}
    if(a==="close"&&(s.phase[i]===R||s.phase[i]===P||m==="revoke-captured"&&s.phase[i]===C))close(i);
    if(a==="cleanup"&&bit(s.cleanup,i)){if(s.members[i])close(i);n.cleanup&=~(1<<i);}
    if(a==="capture"&&s.inflight[l]===-1&&s.q[l].length){
      const j=m==="lifo"?n.q[l].pop():n.q[l].shift();
      if(s.phase[j]===P||m==="capture-closed"){n.phase[j]=C;n.inflight[l]=j;n.members[j]=false;n.cleanup&=~(1<<j);}
    }
    if(a==="invoke"&&s.inflight[l]!==-1){
      const j=s.inflight[l];n.phase[j]=D;n.inflight[l]=-1;n.calls[j]++;
      if((!s.retired||m==="revive-retired")&&(s.reason===0||m==="overwrite-reason"))n.reason=j+1;
      if(m==="double-invoke")n.calls[j]++;
    }
    if(m==="skip-cleanup"&&a==="cleanup"&&bit(s.cleanup,i)){n.phase[i]=s.phase[i];n.members[i]=s.members[i];}
    return n;
  }
  function violation(s,[a,i,l],n){
    if(a==="admit"&&s.retired&&n.phase[i]!==s.phase[i])return "retired-admission";
    if(n.phase.some((p,j)=>n.members[j]!==[R,P].includes(p)))return "membership";
    if(n.phase.some((p,j)=>n.calls[j]!==Number(p===D)))return "exactly-once";
    if(n.phase.some((p,j)=>(n.inflight.includes(j))!==(p===C))||new Set(n.inflight.filter(j=>j!==-1)).size!==n.inflight.filter(j=>j!==-1).length)return "capture-conservation";
    if(n.q.flat().some(j=>![P,X].includes(n.phase[j]))||new Set(n.q.flat()).size!==n.q.flat().length||n.phase.some((p,j)=>p===P&&!n.q[n.lane[j]].includes(j)))return "queue-conservation";
    if(n.retired&&n.members.some((v,j)=>v!==bit(n.cleanup,j)))return "retirement-cleanup";
    if(s.retired&&n.reason!==s.reason)return "retired-target";
    if(s.reason!==0&&n.reason!==s.reason)return "first-reason";
    if(a==="capture"&&s.inflight[l]===-1&&s.q[l].length){
      if(!eq(n.q[l],s.q[l].slice(1)))return "lane-fifo";
      if(s.phase[s.q[l][0]]===X&&n.inflight[l]!==-1)return "closed-tombstone";
    }
    if(a==="capture"&&(!eq(n.q[1-l],s.q[1-l])||n.inflight[1-l]!==s.inflight[1-l]))return "lane-isolation";
    return null;
  }
  function explore(m){
    const key=s=>JSON.stringify(s),nodes=[{s:initial,parent:-1,a:null}],seen=new Set([key(initial)]),w={};let transitions=0;
    function trace(at,a){const out=[a];while(nodes[at].parent!==-1){out.push(nodes[at].a);at=nodes[at].parent}return out.reverse()}
    for(let at=0;at<nodes.length;at++){
      const s=nodes[at].s;
      for(const a of acts){
        const n=step(s,a,m);transitions++;const why=violation(s,a,n);if(why)return {states:nodes.length,transitions,why,witness:trace(at,a)};
        const [op,i,l]=a,record=(k,ok)=>{if(ok&&!w[k])w[k]=trace(at,a)};
        record("bothLanesCaptured",n.inflight.every(j=>j!==-1));
        record("lane1Wins",op==="invoke"&&l===1&&s.inflight[0]!==-1&&s.inflight[1]!==-1&&s.reason===0&&n.reason===s.inflight[1]+1);
        record("lane0Wins",op==="invoke"&&l===0&&s.inflight[0]!==-1&&s.inflight[1]!==-1&&s.reason===0&&n.reason===s.inflight[0]+1);
        record("partialCleanup",op==="cleanup"&&s.cleanup===3&&[1,2].includes(n.cleanup));
        record("captureDuringRetire",op==="capture"&&s.retired&&s.cleanup!==0&&s.inflight[l]===-1&&n.inflight[l]!==-1);
        record("invokeAfterRetire",op==="invoke"&&s.retired&&s.inflight[l]!==-1&&n.calls[s.inflight[l]]===1&&s.reason===0&&n.reason===0);
        record("sameLaneFifo",op==="capture"&&s.q[l].length===2&&s.inflight[l]===-1&&n.inflight[l]===s.q[l][0]);
        record("skipClosed",op==="capture"&&s.inflight[l]===-1&&s.q[l].length>0&&s.phase[s.q[l][0]]===X&&n.inflight[l]===-1&&n.q[l].length===s.q[l].length-1);
        const k=key(n);if(!seen.has(k)){seen.add(k);nodes.push({s:n,parent:at,a})}
      }
    }
    if(Object.keys(w).length!==8)throw Error("vacuity "+JSON.stringify(w));return {states:nodes.length,transitions,witnesses:w};
  }
  const baseline=explore("none");if(baseline.why)throw Error(JSON.stringify(baseline));
  const expected={"admit-retired":"retired-admission","revoke-captured":"capture-conservation","lifo":"lane-fifo","capture-closed":"closed-tombstone","revive-retired":"retired-target","overwrite-reason":"first-reason","double-invoke":"exactly-once","skip-cleanup":"retirement-cleanup"};
  const mutants={};for(const [m,why] of Object.entries(expected)){const r=explore(m);if(r.why!==why)throw Error(m+" "+JSON.stringify(r));mutants[m]=r}
  return {scope:"MODEL_ONLY_TWO_LANES",baseline,mutants};
}
console.log(JSON.stringify(verify()));
