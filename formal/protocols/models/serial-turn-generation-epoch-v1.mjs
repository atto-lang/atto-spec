// Bounded reference model: one serial actor, 2 successive generations,
// 2 dynamically admitted tickets per generation, 2 suspension epochs per ticket.
// Abstract release/notice tokens; no physical memory or supervisor transport claim.
// Callback actions explore all previously issued generation/ticket/epoch identities.
// The input domain is prior issued tokens, not arbitrary forged metadata.
import assert from 'node:assert/strict';
function explore(mutant="none"){
  const initial={g:0,closed:false,retired:false,notice:0,t:[{p:"U",e:0,l:0},{p:"U",e:0,l:0}],old:[0,0]};
  const todo=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0,rejected=0,staleGen=0,staleEpoch=0,duplicate=0,terminal=0;const violations=new Set();
  const active=p=>["R","S","W"].includes(p),settled=p=>["D","X"].includes(p);
  for(let i=0;i<todo.length;i++){
    const s=todo[i], next=[];
    const add=(event,change)=>{const n=JSON.parse(JSON.stringify(s));change(n);next.push({event,n});};
    if(s.t.filter(x=>active(x.p)).length>1)violations.add("serial");
    if(s.t.some(x=>x.l!==Number(settled(x.p))))violations.add("release");
    if(s.notice!==Number(s.retired)||s.retired&&(!s.closed||s.t.some(x=>!settled(x.p)&&x.p!=="U")))violations.add("retire");
    if(!s.closed&&!s.retired){const j=s.t.findIndex(x=>x.p==="U");if(j>=0)add("admit",n=>{n.t[j].p="Q";});}
    if(!s.retired&&!s.t.some(x=>active(x.p))){const j=s.t.findIndex(x=>x.p==="Q");if(j>=0)add("start",n=>{n.t[j].p="R";});}
    if(!s.closed)add("close",n=>{n.closed=true;});
    if(s.closed&&!s.retired&&s.t.every(x=>settled(x.p)||x.p==="U"))add("retire",n=>{n.retired=true;n.notice++;});
    if(s.retired&&s.g===0)add("restart",n=>{n.g=1;n.closed=false;n.retired=false;n.notice=0;n.old=s.t.map(x=>x.e);n.t=s.t.map(()=>({p:"U",e:0,l:0}));});
    for(let j=0;j<2;j++){
      const x=s.t[j];
      if(x.p==="R"&&x.e<2)add("suspend",n=>{n.t[j].p="S";n.t[j].e++;});
      if(x.p==="R")add("finish",n=>{n.t[j].p="D";n.t[j].l++;});
      if(["Q","S","W"].includes(x.p))add("cancel",n=>{n.t[j].p="X";n.t[j].l++;});
      for(let g=0;g<=s.g;g++)for(let e=1;e<=(g===s.g?x.e:s.old[j]);e++)for(const event of ["ready","resume"]){
        const phase=event==="ready"?"S":"W";
        const exact=g===s.g&&e===x.e&&x.p===phase;
        const allow=(g===s.g||mutant==="ignore-generation")&&(e===x.e||mutant==="ignore-epoch")&&(x.p===phase||mutant==="duplicate-resume"&&event==="resume"&&x.p==="R");
        if(allow!==exact)violations.add(g!==s.g?"stale-generation":e!==x.e?"stale-epoch":"duplicate-resume");
        if(allow)add(event,n=>{n.t[j].p=event==="ready"?"W":"R";});
        else{rejected++;if(g!==s.g)staleGen++;else if(e!==x.e)staleEpoch++;else if(event==="resume"&&x.p==="R")duplicate++;}
      }
    }
    if(next.length===0){terminal++;if(!s.retired||s.g!==1)violations.add("unsettled-sink");}
    for(const {event,n} of next){edges++;if(event!=="restart"){if(s.closed&&!n.closed||s.retired&&!n.retired)violations.add("sticky");if(s.t.some((x,j)=>settled(x.p)&&n.t[j].p!==x.p))violations.add("settled");}const key=JSON.stringify(n);if(!seen.has(key)){seen.add(key);todo.push(n);}}
  }
  return {mutant,states:seen.size,edges,rejected,staleGen,staleEpoch,duplicate,terminal,violations:[...violations].sort()};
}
const good=explore();assert.deepEqual(good.violations,[]);assert.ok(good.staleGen>0&&good.staleEpoch>0&&good.duplicate>0&&good.terminal>0);console.log(JSON.stringify(good));
for(const [m,v] of [['ignore-generation','stale-generation'],['ignore-epoch','stale-epoch'],['duplicate-resume','duplicate-resume']]){const r=explore(m);assert.ok(r.violations.includes(v),m);console.log(JSON.stringify(r));}
