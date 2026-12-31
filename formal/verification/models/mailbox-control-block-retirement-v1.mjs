// MODEL_ONLY: stable registry metadata; two client references, two distinct incarnations. Atomic registry lock/retention, no raw-pointer dereference during lookup. Held clients may perform cleanup after close. No liveness, actual allocator, weak memory or compiler refinement claim.
const explore = function explore(mut="none"){
  const start={reg:1,blocks:[{phase:"open",refs:1,charge:1},{phase:"absent",refs:0,charge:0}],clients:[{phase:"idle",gen:0},{phase:"idle",gen:0}]};
  const actions=[["close"],["detach"],["attach"],...Array.from({length:2},(_,i)=>["lookup","acquire","abandon","enter","exit","release"].map(op=>[op,i])).flat(),...Array.from({length:2},(_,i)=>["free","fail"].map(op=>[op,i+1])).flat()];
  const own=c=>c.phase==="held"||c.phase==="using";
  const step=(s,a)=>{
    const [op,i]=a,t=JSON.parse(JSON.stringify(s)),c=s.clients[i],d=t.clients[i],cur=s.reg?s.blocks[s.reg-1]:null;
    if(op==="lookup"){if(c.phase!=="idle"||!s.reg)return null;d.phase="lookup";d.gen=s.reg;}
    else if(op==="abandon"){if(c.phase!=="lookup")return null;d.phase="idle";d.gen=0;}
    else if(op==="acquire"){
      if(c.phase!=="lookup"||!s.reg||(s.reg!==c.gen&&mut!=="stale-acquire")||(cur.phase!=="open"&&mut!=="closed-acquire"))return null;
      d.phase="held";d.gen=s.reg;if(mut!=="omit-ref")t.blocks[s.reg-1].refs++;
    }
    else if(op==="enter"){if(c.phase!=="held")return null;d.phase="using";}
    else if(op==="exit"){if(c.phase!=="using")return null;d.phase="held";}
    else if(op==="release"){if(c.phase!=="held"&&!(mut==="drop-active"&&c.phase==="using"))return null;t.blocks[c.gen-1].refs--;d.phase="idle";d.gen=0;}
    else if(op==="close"){if(!cur||cur.phase!=="open")return null;t.blocks[s.reg-1].phase="closed";}
    else if(op==="detach"){if(!cur||(cur.phase!=="closed"&&mut!=="detach-open"))return null;t.blocks[s.reg-1].phase="detached";t.blocks[s.reg-1].refs--;t.reg=0;}
    else if(op==="attach"){if(s.reg||s.blocks[1].phase!=="absent")return null;t.reg=2;t.blocks[1]={phase:"open",refs:1,charge:1};}
    else if(op==="free"||op==="fail"){
      const b=s.blocks[i-1],v=t.blocks[i-1];
      if(b.phase!=="detached"||(b.refs!==0&&mut!=="early-free"))return null;
      v.phase=op==="free"?"freed":"quarantined";
      if(op==="free"||mut==="early-debit")v.charge=0;
    }else throw Error(op);
    return t;
  };
  const check=(s,a,t)=>{
    const [op,i]=a,c=s.clients[i];
    if(op==="acquire"&&c.gen!==s.reg)return "stale lookup acquired replacement";
    if(op==="acquire"&&s.blocks[s.reg-1].phase!=="open")return "acquire after close";
    if(op==="detach"&&s.blocks[s.reg-1].phase!=="closed")return "detach before closure";
    if(op==="release"&&c.phase==="using")return "release active access";
    for(let g=1;g<=2;g++){
      const b=t.blocks[g-1],holders=t.clients.filter(x=>own(x)&&x.gen===g).length,registered=Number(t.reg===g);
      if(b.refs!==holders+registered||b.refs<0)return "reference conservation";
      if(registered!==Number(["open","closed"].includes(b.phase)))return "registry binding";
      if(["freed","quarantined","absent"].includes(b.phase)&&b.refs!==0)return "physical reclamation with live reference";
      if(b.charge!==Number(["open","closed","detached","quarantined"].includes(b.phase)))return "charge conservation";
    }
    return null;
  };
  const q=[{s:start,trace:[]}],seen=new Set([JSON.stringify(start)]);let edges=0,enabled=0,overlap=0,stale=0,quarantine=0,freed=0;
  for(let k=0;k<q.length;k++){
    const {s,trace}=q[k];
    if(s.reg===2&&s.blocks[0].refs>0)overlap++;
    if(s.reg===2&&s.clients.some(c=>c.phase==="lookup"&&c.gen===1))stale++;
    if(s.blocks.some(b=>b.phase==="quarantined"))quarantine++;
    if(s.blocks.some(b=>b.phase==="freed"))freed++;
    for(const a of actions){edges++;const t=step(s,a);if(!t)continue;enabled++;const bad=check(s,a,t);if(bad)return {bad,trace:[...trace,a],states:seen.size,edges};const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push({s:t,trace:[...trace,a]});}}
  }
  return {states:seen.size,edges,enabled,denied:edges-enabled,overlap,stale,quarantine,freed};
};
const modes=["stale-acquire","closed-acquire","omit-ref","drop-active","detach-open","early-free","early-debit"];
const baseline=explore(),mutants=modes.map(m=>({m,...explore(m)}));
if(baseline.states!==439||baseline.edges!==8341||baseline.enabled!==1548||!baseline.overlap||!baseline.stale||!baseline.quarantine||!baseline.freed||mutants.some(x=>!x.bad))throw Error(JSON.stringify({baseline,mutants}));
console.log(JSON.stringify({baseline,mutants}));
