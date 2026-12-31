// Independent finite event-labelled oracle, not TLC execution or runtime proof.
export function explore(ticketCount, mutant='none') {
  if (!Number.isInteger(ticketCount)||ticketCount<1||ticketCount>4)throw Error('ticket bound');
  // 0 unused, 1 queued, 2 running, 3 completed, 4 cancelled, 5 acknowledged.
  const initial={live:true,open:true,tickets:Array(ticketCount).fill(0)};
  const key=s=>JSON.stringify(s);
  const seen=new Set([key(initial)]), queue=[initial]; let transitions=0;
  const violations=new Set();
  // Rank bounds non-stuttering transitions, not elapsed time or fairness.
  const rank=s=>Number(s.live)+Number(s.open)+s.tickets.reduce((sum,t)=>sum+[4,3,2,1,0,0][t],0);
  const initialRank=rank(initial); let sinks=0;
  for(let i=0;i<queue.length;i++){
    const s=queue[i];
    if(!s.live&&(s.open||s.tickets.some(t=>t===1||t===2)))violations.add('terminal');
    const candidates=[];
    const add=(event,t,next)=>candidates.push({event,t,next});
    if(s.open)add('close',-1,{...s,open:false});
    if(s.live)add('terminate',-1,{live:false,open:false,tickets:s.tickets.map(t=>t===1||t===2?4:t)});
    if(mutant==='resurrection'&&!s.live)add('resurrect',-1,{...s,live:true,open:true});
    for(let t=0;t<ticketCount;t++){
      const a=s.tickets[t];
      const change=(event,b)=>{const tickets=s.tickets.slice();tickets[t]=b;add(event,t,{...s,tickets});};
      if(s.live&&(s.open||mutant==='closed-submit')&&a===0)change('submit',1);
      if(s.live&&a===1)change('start',2);
      if(s.live&&a===2)change('finish',3);
      if(a===1||a===2)change('cancel',4);
      if(a===3||mutant==='duplicate-ack'&&a===5)change('ack',5);
      if(mutant==='cancel-resurrect'&&a===4&&s.live)change('start',2);
    }
    if(candidates.length===0){
      sinks++;
      if(s.live||s.open||s.tickets.some(t=>t===1||t===2||t===3))violations.add('unsettled-sink');
    }
    for(const {event,t,next} of candidates){
      transitions++;
      if(rank(next)>=rank(s))violations.add('nondecreasing-rank');
      if(!s.live&&next.live)violations.add('sticky-life');
      if(!s.open&&next.open)violations.add('sticky-closure');
      if(event==='submit'&&(!s.live||!s.open||s.tickets[t]!==0))violations.add('admission');
      if(event==='ack'&&s.tickets[t]!==3)violations.add('ack-once');
      for(let k=0;k<ticketCount;k++){
        if(s.tickets[k]===4&&next.tickets[k]!==4)violations.add('cancel-sticky');
        if(s.tickets[k]===5&&next.tickets[k]!==5)violations.add('ack-sticky');
        if(s.tickets[k]===3&&![3,5].includes(next.tickets[k]))violations.add('completion-sticky');
      }
      const k=key(next);if(!seen.has(k)){seen.add(k);queue.push(next);}
    }
  }
  return {ticketCount,mutant,states:seen.size,transitions,sinks,initialRank,violations:[...violations].sort()};
}
