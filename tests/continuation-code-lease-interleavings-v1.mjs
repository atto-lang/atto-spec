// Source-free bounded model only; no scheduler refinement, hardware evidence or guest certification.
// Run: node tests/continuation-code-lease-interleavings-v1.mjs
function verify() {
  // Two abstract tickets, one upgrade. Events are atomic, and each ticket
  // has one lifetime. This deliberately does not model machine memory order.
  const assert=(v,m)=>{if(!v)throw Error(m)};
  const fresh=()=>({phase:"new",code:null,admissions:0,quiescent:false});
  const initial={current:0,oldResident:true,tickets:[fresh(),fresh()]};
  const events=[{op:"upgrade"},{op:"retire_old"}];
  for(const i of [0,1])for(const op of ["issue","admit","cancel","finish","quiesce","release"])events.push({op,i});
  const holds=t=>["waiting","admitted","completed","cancelled"].includes(t.phase);
  const oldHeld=s=>s.tickets.some(t=>holds(t)&&t.code===0);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function step(s,e) {
    const n=JSON.parse(JSON.stringify(s));
    if(e.op==="upgrade") {
      if(s.current===0)n.current=1;
    }else if(e.op==="retire_old") {
      if(s.current===1&&s.oldResident&&!oldHeld(s))n.oldResident=false;
    }else{
      const t=n.tickets[e.i];
      switch(e.op){
        case "issue": if(t.phase==="new"){t.phase="waiting";t.code=s.current;} break;
        case "admit": if(t.phase==="waiting"){t.phase="admitted";t.admissions++;} break;
        case "cancel": if(t.phase==="waiting")t.phase="cancelled"; break;
        case "finish": if(t.phase==="admitted")t.phase="completed"; break;
        case "quiesce": if(t.phase==="completed"||t.phase==="cancelled")t.quiescent=true; break;
        case "release": if((t.phase==="completed"||t.phase==="cancelled")&&t.quiescent)t.phase="released"; break;
        default: throw Error("unknown event");
      }
    }
    return n;
  }
  function invariant(s){
    assert(s.current===0||s.current===1,"invalid code generation");
    assert(s.oldResident||s.current===1,"active generation retired");
    assert(!oldHeld(s)||s.oldResident,"outstanding old code lease");
    for(const t of s.tickets){
      assert(t.admissions===0||t.admissions===1,"admission multiplicity");
      if(t.phase==="new")assert(t.code===null&&t.admissions===0&&!t.quiescent,"new ticket history");
      else assert(t.code===0||t.code===1,"missing code generation");
      if(["waiting","cancelled"].includes(t.phase))assert(t.admissions===0,"pre-admission terminal history");
      if(["admitted","completed"].includes(t.phase))assert(t.admissions===1,"missing admission");
      if(t.phase==="released")assert(t.quiescent,"release before quiescence");
      if(t.quiescent)assert(["completed","cancelled","released"].includes(t.phase),"early quiescence");
    }
  }
  const queue=[initial],seen=new Set(),witness=new Set();let checked=0,changed=0;
  for(let k=0;k<queue.length;k++){
    const s=queue[k],key=JSON.stringify(s);
    if(seen.has(key))continue;seen.add(key);invariant(s);
    if(s.current===1&&oldHeld(s))witness.add("upgrade_with_old_lease");
    if(!s.oldResident)witness.add("old_code_retired");
    if(s.tickets.every(t=>t.phase==="released"))witness.add("both_released");
    if(s.tickets.some(t=>t.phase==="cancelled"))witness.add("cancelled");
    if(s.tickets.some(t=>t.phase==="completed"))witness.add("completed");
    for(const e of events){
      const n=step(s,e);checked++;invariant(n);
      if(e.i!==undefined){
        const a=s.tickets[e.i],b=n.tickets[e.i];
        assert(same(s.tickets[1-e.i],n.tickets[1-e.i]),"cross-ticket transition");
        assert(s.current===n.current&&s.oldResident===n.oldResident,"ticket changed global code");
        if(a.code!==null)assert(a.code===b.code,"code binding changed");
        if(e.op==="admit")assert(b.admissions-a.admissions===Number(a.phase==="waiting"),"admission gate");
        if(e.op==="cancel"&&a.phase!=="waiting")assert(same(a,b),"late cancellation changed outcome");
        if(e.op==="release"&&!a.quiescent)assert(same(a,b),"unquiet release");
      }else{
        assert(same(s.tickets,n.tickets),"global action changed tickets");
        if(e.op==="retire_old"&&oldHeld(s))assert(n.oldResident,"retirement crossed live lease");
      }
      if(!same(s,n)){changed++;queue.push(n);}
    }
  }
  assert(witness.size===5,"missing reachable control outcomes");
  return {states:seen.size,eventChecks:checked,changingEdges:changed,witnesses:[...witness].sort(),certification:false};
}
console.log(JSON.stringify(verify(), null, 2));
