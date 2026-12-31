// Finite election crash model. No Raft implementation, disk I/O, or network proof.
function verifyPersistedVote(){
  // One term, fixed three-voter group, two eligible candidates.
  // An issued vote response is retained by its recipient even across voter crash.
  const start={disk:[0,0,0],ram:[0,0,0],up:7,acks:[0,0]};
  const key=s=>JSON.stringify(s);
  const pop=m=>((m&1)!==0)+((m&2)!==0)+((m&4)!==0);
  function explore(earlyReply){
    const queue=[{s:start,trace:[]}],seen=new Set([key(start)]);
    let edges=0,crashes=0,restarts=0,persists=0,replies=0;
    for(let q=0;q<queue.length;q++){
      const {s,trace}=queue[q];
      if(pop(s.acks[0])>=2&&pop(s.acks[1])>=2)
        return {safe:false,states:seen.size,edges,witness:trace};
      function step(t,action){
        edges++;
        const k=key(t);
        if(!seen.has(k)){seen.add(k);queue.push({s:t,trace:[...trace,action]});}
      }
      for(let i=0;i<3;i++){
        const bit=1<<i;
        if(!(s.up&bit)){
          const t={...s,ram:s.ram.slice(),up:s.up|bit};
          t.ram[i]=s.disk[i];step(t,["restart",i]);restarts++;continue;
        }
        const crashed={...s,ram:s.ram.slice(),up:s.up&~bit};
        crashed.ram[i]=0;step(crashed,["crash",i]);crashes++;
        for(const c of [1,2]){
          if(s.ram[i]===0&&s.disk[i]===0){
            const t={...s,ram:s.ram.slice()};t.ram[i]=c;
            step(t,["choose",i,c]);
          }
          if(s.ram[i]===c&&s.disk[i]===0){
            const t={...s,disk:s.disk.slice()};t.disk[i]=c;
            step(t,["persist",i,c]);persists++;
          }
          if(s.ram[i]===c&&(earlyReply||s.disk[i]===c)&&!(s.acks[c-1]&bit)){
            const t={...s,acks:s.acks.slice()};t.acks[c-1]|=bit;
            step(t,["reply",i,c]);replies++;
          }
        }
      }
    }
    return {safe:true,states:seen.size,edges,crashes,restarts,persists,replies};
  }
  const correct=explore(false),mutant=explore(true);
  if(!correct.safe||mutant.safe)throw Error("election safety or negative control failed");
  return {status:"PASS",correct,earlyReplyNegativeControl:mutant,scope:"one term, fixed three-voter set, two eligible candidates, abstract durable storage and authenticated responses"};
}
console.log(JSON.stringify(verifyPersistedVote()));
