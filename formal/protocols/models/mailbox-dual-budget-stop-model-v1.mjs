// Experimental dual-budget mailbox STOP model; not normative language semantics.
function exploreMailboxRetirement(policy, mutant = "none") {
  // MODEL_ONLY: three one-use messages, two records, two charged bytes.
  // Atomic abstract transitions. Receipt authenticity and scheduler execution assumed.
  const charges = [policy === "min1" ? 1 : 0, 1, 2];
  const capacity = 2;
  // phase: 0 unused, 1 queued, 2 executing, 3 cancelled queued,
  // 4 cancelled executing, 5 physically returned.
  const initial = {phase:[0,0,0], closed:false, ack:false, records:0, bytes:0};
  const active = p => p >= 1 && p <= 4;
  const queued = p => p === 1 || p === 3;
  const executing = p => p === 2 || p === 4;
  const key = s => JSON.stringify(s);
  const actions = ["stop","ack", ...charges.flatMap((_,i)=>["admit","dispatch","cancel","return"].map(op=>`${op}:${i}`))];
  function next(s, action) {
    if (s.ack) return null;
    const [op,index] = action.split(":");
    const i=Number(index), p=s.phase[i], c=charges[i];
    const t={...s,phase:[...s.phase]};
    if(op==="stop"){if(s.closed)return null;t.closed=true;return t}
    if(op==="ack"){
      if(!s.closed || (mutant!=="ignore_queue"&&s.phase.some(queued)) || (mutant!=="ignore_running"&&s.phase.some(executing)))return null;
      t.ack=true;return t;
    }
    if(op==="admit"){
      const r=mutant==="empty_no_record"&&c===0?0:1;
      if(s.closed||p!==0||s.records+r>capacity||s.bytes+c>capacity)return null;
      t.phase[i]=1;t.records+=r;t.bytes+=c;
    }else if(op==="dispatch"){
      if(s.closed||p!==1)return null;
      t.phase[i]=2;
    }else if(op==="cancel"){
      if(p!==1&&p!==2)return null;
      t.phase[i]=p===1?3:4;
      if(mutant==="cancel_refund"){t.records--;t.bytes-=c}
    }else if(op==="return"){
      // A queued message can only be physically discarded after STOP or cancellation.
      if(!executing(p)&&p!==3&&!(p===1&&s.closed))return null;
      t.phase[i]=5;t.records--;t.bytes-=c;
    }else throw Error("unknown command");
    return t;
  }
  const queue=[{s:initial,path:[]}], seen=new Set([key(initial)]);
  let transitions=0, rejected=0, acknowledged=0, cancellationStates=0, zeroLiveStates=0;
  for(let pos=0;pos<queue.length;pos++){
    const {s,path}=queue[pos];
    // Independent accounting oracle: derive debt from the lifecycle states.
    const outstanding=s.phase.reduce((n,p)=>n+Number(active(p)),0);
    const charged=s.phase.reduce((n,p,i)=>n+(active(p)?charges[i]:0),0);
    if(s.records!==outstanding||s.bytes!==charged||outstanding>capacity||charged>capacity||s.records<0||s.bytes<0||(s.ack&&(!s.closed||outstanding!==0))){
      return {policy,mutant,violation:path,states:seen.size,transitions,rejected};
    }
    if(s.ack)acknowledged++;
    if(s.phase.some(p=>p===3||p===4))cancellationStates++;
    if(charges[0]===0&&active(s.phase[0]))zeroLiveStates++;
    for(const a of actions){
      const t=next(s,a);
      if(!t){rejected++;continue}
      transitions++;
      if(s.closed&&!t.closed)throw Error("closure regressed");
      if(s.closed&&a.startsWith("admit:"))throw Error("post-STOP admission");
      if(!seen.has(key(t))){seen.add(key(t));queue.push({s:t,path:[...path,a]})}
    }
  }
  return {policy,mutant,states:seen.size,transitions,rejected,acknowledged,cancellationStates,zeroLiveStates,violation:null};
}

function checkMailboxRetirement(){
  const positives=["payload","min1"].map(policy=>exploreMailboxRetirement(policy));
  const negatives=["empty_no_record","cancel_refund","ignore_queue","ignore_running"].map(mutant=>exploreMailboxRetirement("payload",mutant));
  if(positives.some(x=>x.violation!==null||x.acknowledged===0||x.cancellationStates===0)||positives[0].zeroLiveStates===0||negatives.some(x=>x.violation===null))throw Error("mailbox retirement model control failed");
  return {scope:"MODEL_ONLY; bounded one-use messages; no runtime refinement or liveness",positives,negatives};
}

console.log(JSON.stringify(checkMailboxRetirement(),null,2));
