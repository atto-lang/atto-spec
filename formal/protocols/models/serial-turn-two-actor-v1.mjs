// Bounded reference, not compiler/runtime certification. Two actors share one worker;
// 1 or 2 pre-admitted FIFO tickets each, at most one suspension per ticket.
// Cancellation of queued/suspended/ready work only; no generation restart or fairness.
// Explicit retirement notice is an abstract token, not external delivery.
import assert from 'node:assert/strict';
function explore(n=2, mutant="none") {
  if (![1,2].includes(n)) throw Error("bound");
  const initial=Array.from({length:2},()=>({t:Array(n).fill("Q"),owner:-1,closed:false,retired:false,notice:0,release:Array(n).fill(0)}));
  const seen=new Set([JSON.stringify(initial)]), q=[initial], violations=new Set();let edges=0,sinks=0,otherActorProgress=0;
  const done=t=>t==="D"||t==="X", active=t=>["R","S","W","R2"].includes(t), running=t=>t==="R"||t==="R2";
  for(let k=0;k<q.length;k++){
    const s=q[k], work=s.reduce((a,b)=>a+b.t.filter(running).length,0), next=[];
    const add=(i,j,event,change)=>{const p=JSON.parse(JSON.stringify(s));change(p[i]);next.push({p,i,j,event});};
    for(let i=0;i<2;i++){
      const a=s[i], first=a.t.indexOf("Q"), free=work===0;
      if(a.t.filter(active).length>1 || (a.owner===-1?a.t.some(active):!active(a.t[a.owner])))violations.add("logical-turn");
      if(work>1)violations.add("worker-exclusive");
      if(a.retired&&(!a.closed||a.owner!==-1||!a.t.every(done)||a.notice!==1))violations.add("retirement");
      if(!a.retired&&a.notice!==0)violations.add("notice");
      a.t.forEach((t,j)=>{if(a.release[j]!==Number(done(t)))violations.add("release-once");});
      if(!a.closed)add(i,-1,"close",b=>{b.closed=true;});
      if(!a.retired&&free&&a.owner===-1&&first!==-1){
        const j=mutant==="skip-fifo"?a.t.lastIndexOf("Q"):first;
        add(i,j,"start",b=>{b.t[j]="R";b.owner=j;});
        if(s[1-i].t.includes("S"))otherActorProgress++;
      }
      for(let j=0;j<n;j++){
        const t=a.t[j];
        if(t==="R")add(i,j,"suspend",b=>{b.t[j]="S";if(mutant==="release-turn")b.owner=-1;});
        if(t==="S")add(i,j,"ready",b=>{b.t[j]="W";});
        if((t==="W"&&free)||(mutant==="duplicate-resume"&&t==="R2"))add(i,j,"resume",b=>{b.t[j]="R2";});
        if(running(t))add(i,j,"finish",b=>{b.t[j]="D";b.owner=-1;b.release[j]+=mutant==="double-release"?2:1;});
        if(["Q","S","W"].includes(t))add(i,j,"cancel",b=>{b.t[j]="X";if(b.owner===j)b.owner=-1;b.release[j]++;});
      }
      if(a.closed&&!a.retired&&(mutant==="early-retire"||(a.owner===-1&&a.t.every(done))))add(i,-1,"retire",b=>{b.retired=true;b.notice++;});
    }
    if(!next.length){sinks++;if(!s.every(a=>a.retired))violations.add("unsettled-sink");}
    for(const {p,i,j,event} of next){
      edges++;
      const a=s[i], b=p[i];
      if(event==="start"&&(a.owner!==-1||a.t.slice(0,j).includes("Q")))violations.add("fifo-start");
      if(event==="resume"&&(a.t[j]!=="W"||a.owner!==j||work!==0))violations.add("resume-once");
      if(a.retired&&JSON.stringify(a)!==JSON.stringify(b))violations.add("retired-sticky");
      a.t.forEach((t,k)=>{if(done(t)&&b.t[k]!==t)violations.add("terminal-sticky");});
      const key=JSON.stringify(p);if(!seen.has(key)){seen.add(key);q.push(p);}
    }
  }
  return {n,mutant,states:seen.size,edges,sinks,otherActorProgress,violations:[...violations].sort()};
}
for(const n of [1,2]) { const r=explore(n); assert.deepEqual(r.violations,[]); assert.ok(r.otherActorProgress>0 && r.sinks>0); console.log(JSON.stringify(r)); }
for(const [m,v] of [['release-turn','logical-turn'],['duplicate-resume','resume-once'],['early-retire','retirement'],['double-release','release-once'],['skip-fifo','fifo-start']]) { const r=explore(2,m); assert.ok(r.violations.includes(v),m); console.log(JSON.stringify(r)); }
