// Independent bounded reference; not compiled guest/runtime evidence.
// Run: node models/hybrid-actor-admission-v1.mjs
function verify(){
  const assert=(v,m)=>{if(!v)throw Error(m)};
  const start={life:0,g:0,q:[0,0,0],reserve:0,seq:0,timerSeq:0,armed:0,active:-1,next:0,startup:0};
  const key=s=>JSON.stringify(s);
  const cap=2;
  function choices(s,mutant=""){
    const out=[];
    const add=(name,change,meta={})=>{const t={...s,q:[...s.q]};change(t);out.push({name,t,...meta})};
    const used=s.q[0]+s.q[1]+s.reserve;
    if(s.life===0&&s.g<2)add("start",t=>{t.life=1;t.g++;t.seq=0;t.timerSeq=0;t.armed=0;t.startup=1;t.next=0});
    if(s.life===1){
      if(used<cap||mutant==="overbook")add("push",t=>t.q[0]++);
      if(used<cap&&s.reserve<1&&s.seq<2)add("pull",t=>{t.reserve++;t.seq++});
      if(s.reserve){
        for(const token of [0,1,2])for(const ticket of [1,2])if((token===s.g||mutant==="stale")&&(ticket===s.seq||mutant==="staleTicket"))add("completion",t=>{t.reserve--;t.q[1]++},{token,ticket});
        add("cancelPull",t=>t.reserve--);
      }
      // One-shot timer with a reserved independent slot. No generation/ticket reuse.
      if(!s.armed&&!s.q[2]&&s.timerSeq<2)add("armTimer",t=>{t.timerSeq++;t.armed=1});
      if(s.armed||s.q[2])add("cancelTimer",t=>{t.armed=0;t.q[2]=0});
      if(s.armed||mutant==="duplicateTimer"){
        for(const token of [0,1,2])for(const ticket of [1,2])
          if((token===s.g||mutant==="stale")&&(ticket===s.timerSeq||mutant==="staleTimer"))
            add("timer",t=>{t.armed=0;t.q[2]=1},{token,ticket});
      }
      if(s.active===-1||mutant==="reentrant"){
        if(s.startup)add("dispatch",t=>{t.startup=0;t.active=3},{lane:3});
        else {
          const order=[0,1,2].map(i=>(s.next+i)%3);
          const lane=(mutant==="unfair"?[0,1,2]:order).find(i=>s.q[i]>0);
          if(lane!==undefined)add("dispatch",t=>{t.q[lane]--;t.active=lane;t.next=mutant==="stuckCursor"?s.next:(lane+1)%3},{lane});
        }
      }
      add("stop",t=>{t.life=2;t.q=[0,0,0];t.reserve=0;t.armed=0;t.startup=0});
    }
    if(s.active!==-1)add("finish",t=>{t.active=-1});
    if(s.life===2&&s.active===-1)add("retire",t=>{t.life=0;t.next=0});
    return out;
  }
  function check(s,e){
    const t=e.t;
    assert(t.q.every(n=>Number.isInteger(n)&&n>=0),"nonnegative");
    assert(t.q[0]+t.q[1]+t.reserve<=cap,"mailbox-credit");
    assert(t.q[2]+t.armed<=1&&t.reserve<=1,"timer/pull bound");
    assert(t.life===1||(!t.reserve&&!t.armed&&!t.startup&&t.q.every(x=>!x)),"no admission after stop");
    assert(t.life!==0||t.active===-1,"retirement fence");
    if(e.name==="dispatch"){
      assert(s.active===-1&&s.life===1,"nonreentrant");
      if(s.startup)assert(e.lane===3,"startup first");
      else {
        const distance=(e.lane-s.next+3)%3;
        for(let i=0;i<distance;i++)assert(!s.q[(s.next+i)%3],"round-robin");
        assert(s.q[e.lane]>0,"dispatch requires pending work");
        // A continuously pending lane that loses this dispatch must move
        // strictly closer to service. This bounds bypasses in dispatch turns,
        // not elapsed time; a nonterminating active turn can still stall.
        for(let lane=0;lane<3;lane++)if(lane!==e.lane&&s.q[lane]>0){
          const before=(lane-s.next+3)%3,after=(lane-t.next+3)%3;
          assert(after<before,"pending lane rank decreases");
        }
        assert(t.next===(e.lane+1)%3,"cursor advances after dispatch");
      }
    }
    if(e.name==="completion"||e.name==="timer")assert(e.token===s.g,"generation fence");
    if(e.name==="completion"){
      assert(e.ticket===s.seq,"exact pull ticket");
      assert(s.reserve===t.reserve+1&&t.q[1]===s.q[1]+1,"reservation conversion");
    }
    if(e.name==="pull")assert(t.seq===s.seq+1&&t.seq<=2,"nonwrapping pull ticket");
    if(e.name==="armTimer")assert(!s.armed&&!s.q[2]&&t.timerSeq===s.timerSeq+1&&t.timerSeq<=2&&t.armed===1,"timer reservation");
    if(e.name==="timer"){
      assert(s.armed===1&&!s.q[2],"one shot timer settlement");
      assert(e.ticket===s.timerSeq,"exact timer ticket");
      assert(t.armed===0&&t.q[2]===1,"timer reservation conversion");
    }
    if(e.name==="cancelTimer")assert(!t.armed&&!t.q[2]&&s.active===t.active,"timer cancellation preserves running turn");
    if(e.name==="start")assert(s.life===0&&t.g===s.g+1&&t.startup===1,"autonomous startup");
    if(e.name==="stop")assert(t.active===s.active,"cooperative stop");
  }
  function explore(mutant=""){
    const queue=[start],seen=new Set([key(start)]),kinds=new Set();let edges=0;
    for(let i=0;i<queue.length;i++)for(const e of choices(queue[i],mutant)){
      check(queue[i],e);edges++;kinds.add(e.name);
      if(!seen.has(key(e.t))){seen.add(key(e.t));queue.push(e.t)}
      assert(queue.length<100000,"exploration bound");
    }
    return {states:seen.size,edges,kinds:[...kinds].sort()};
  }
  const baseline=explore();const controls={};
  for(const m of ["overbook","stale","staleTicket","staleTimer","duplicateTimer","reentrant","unfair","stuckCursor"]){
    let caught;try{explore(m)}catch(e){caught=e.message}
    assert(caught&&caught!=="exploration bound",`mutant survived: ${m}`);
    controls[m]=caught;
  }
  return {scope:"BOUNDED_HYBRID_ACTOR_REFERENCE_ONLY",capacity:cap,maxGeneration:2,maxTicketsPerGeneration:2,maxTimerTicketsPerGeneration:2,...baseline,controls};
}
console.log(JSON.stringify(verify(), null, 2));
