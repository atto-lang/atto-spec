import test from "node:test";
import assert from "node:assert/strict";
import { elaborateUnary, dualGraph } from "../scripts/actor-protocol-typestate-par-v1.mjs";

function exercise(elaborate,dual){
  let checks=0,graphs=0;
  const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error("mismatch "+JSON.stringify([a,b]));};
  const bad=(f,s)=>{checks++;try{f()}catch(e){if(String(e).includes(s))return;throw e}throw Error("expected "+s)};
  const p={name:"FileSession",actor_kind:"actor",initial:"Unopened",states:["Unopened","Opened","Closed"],terminal_states:["Closed"],transitions:[
    {from:"Unopened",message:"OpenFile",kind:"call",reply:"OpenResult",to:"Opened"},
    {from:"Opened",message:"ReadFile",kind:"call",reply:"ReadResult",to:"Opened"},
    {from:"Opened",message:"CloseFile",kind:"call",reply:"CloseResult",to:"Closed"}]};
  const header={sends:p.transitions.map(t=>t.message),receives:p.transitions.map(t=>t.reply)};
  const c=elaborate(p,header,"client"),s=elaborate(p,{sends:header.receives,receives:header.sends},"server");
  eq(dual(c),s);eq(dual(s),c);eq(c.nodes.length,6);eq(c.edges.length,6);
  eq(c.edges.filter(e=>e[0]===c.initial).map(e=>e.slice(1,3)),[["send","OpenFile"]]);
  eq(c.edges.filter(e=>c.terminals.includes(e[0])).length,0);
  eq(elaborate({...p,states:[...p.states].reverse(),transitions:[...p.transitions].reverse()},{sends:[...header.sends].reverse(),receives:[...header.receives].reverse()},"client"),c);
  eq(Object.isFrozen(c.edges)&&c.edges.every(Object.isFrozen),true);
  bad(()=>elaborate(p,header,undefined),"role");
  bad(()=>elaborate(p,header,"server"),"inventory");
  bad(()=>elaborate(p,{...header,sends:["OpenFile"]},"client"),"inventory");
  bad(()=>elaborate(p,{...header,sends:[...header.sends,"Extra"]},"client"),"inventory");
  bad(()=>elaborate(p,{...header,sends:["OpenFile","OpenFile"]},"client"),"inventory");
  bad(()=>elaborate(p,{...header,sends:Array(3)},"client"),"inventory");
  bad(()=>elaborate(p,{...header,receives:["bad!"]},"client"),"inventory");
  bad(()=>elaborate({...p,transitions:[{from:"Unopened",to:"Opened",message:"OpenFile",kind:"stream",item:"OpenResult"},...p.transitions.slice(1)]},header,"client"),"unary");
  bad(()=>elaborate({...p,transitions:[...p.transitions,{from:"Opened",to:"Closed",message:"OpenFile",reply:"Wrong",kind:"call"}]},header,"client"),"inconsistent");
  // Exhaust forward DAGs plus independent self-loop inclusion at each nonterminal.
  for(let mask=1;mask<64;mask++){
    const states=["A","B","C","D"],ts=[];let bit=0;
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++,bit++)if(mask&(1<<bit))ts.push({from:states[i],to:states[j],message:"M"+i+j,reply:"R"+i+j,kind:"call"});
    const reach=new Set(["A"]),end=new Set(["D"]);
    for(const t of ts)if(reach.has(t.from))reach.add(t.to);
    for(const t of [...ts].reverse())if(end.has(t.to))end.add(t.from);
    if(reach.size!==4||end.size!==4)continue;
    for(let loops=0;loops<8;loops++){
      graphs++;
      const rules=[...ts];for(let i=0;i<3;i++)if(loops&(1<<i))rules.push({from:states[i],to:states[i],message:"L"+i,reply:"LR"+i,kind:"call"});
      const q={name:"Graph",actor_kind:"actor",initial:"A",states,terminal_states:["D"],transitions:rules};
      const h={sends:rules.map(t=>t.message),receives:rules.map(t=>t.reply)};
      const g=elaborate(q,h,"client"),d=elaborate(q,{sends:h.receives,receives:h.sends},"server");
      eq(dual(g),d);eq(dual(d),g);eq(g.edges.length,2*rules.length);
      for(const t of rules){
        const a=g.edges.filter(e=>e[0]===JSON.stringify(["state",t.from])&&e[2]===t.message);
        eq(a.length,1);eq(a[0][1],"send");
        eq(g.edges.filter(e=>e[0]===a[0][3]),[[a[0][3],"receive",t.reply,JSON.stringify(["state",t.to])]]);
      }
    }
  }
  eq(graphs,80);return {checks,graphs};
}

test("finite unary graphs and dual roles, including productive self-loops",()=>{ const r=exercise(elaborateUnary,dualGraph); assert.equal(r.graphs,80); assert.ok(r.checks>1000); console.log(JSON.stringify(r)); });
test("base validator still rejects unreachable states",()=>assert.throws(()=>elaborateUnary({name:"P",actor_kind:"actor",initial:"A",states:["A","B","C"],terminal_states:["B"],transitions:[{from:"A",to:"B",message:"M",reply:"R",kind:"call"}]},{sends:["M"],receives:["R"]},"client"),/unreachable/));

// Two unary sessions share a bounded request FIFO. This is a finite abstract
// product, not a mailbox implementation or a progress theorem. Read self-loops
// deliberately collapse repeat counts; each session may have one pending call.
function checkSharedMailbox(capacity, mutant = "") {
  const initial = {sessions:[0,1].map(()=>({client:0,server:0,phase:"ready",target:null})), fifo:[]};
  const legal = (q,t) => (q===0&&t===1)||(q===1&&(t===1||t===2));
  const key = JSON.stringify;
  const clone = x => JSON.parse(key(x));
  function invariant(s) {
    if(s.fifo.length>capacity || new Set(s.fifo).size!==s.fifo.length ||
       s.fifo.some(i=>i!==0&&i!==1)) return "FIFO capacity or ownership";
    for(let i=0;i<2;i++){
      const p=s.sessions[i];
      if(![0,1,2].includes(p.client)||![0,1,2].includes(p.server)) return "state domain";
      if((p.phase==="admitted")!==s.fifo.includes(i)) return "pending/FIFO correspondence";
      if(p.phase==="admitted" && (p.client!==p.server||!legal(p.client,p.target))) return "admission does not advance";
      if(p.phase==="committed" && (p.server!==p.target||!legal(p.client,p.server))) return "commit awaits matching reply";
      if(["ready","done"].includes(p.phase) && (p.client!==p.server||p.target!==null)) return "settled endpoints agree";
      if(p.phase==="done"&&p.client!==2) return "terminal-only completion";
      if(p.phase==="aborted"&&p.target!==null) return "abort settles pending obligation";
      if(!["ready","admitted","committed","done","aborted"].includes(p.phase)) return "phase domain";
    }
    return null;
  }
  function successors(s) {
    const out=[];
    function add(i,op,change){const t=clone(s);change(t,t.sessions[i]);out.push({i,op,t});}
    for(let i=0;i<2;i++){
      const p=s.sessions[i];
      if(p.phase==="ready"){
        for(let dst=1;dst<=2;dst++)if(legal(p.client,dst)){
          if(s.fifo.length<capacity)add(i,"admit",(t,x)=>{
            x.phase="admitted";x.target=dst;t.fifo.push(i);
            if(mutant==="advance_on_admit")x.client=dst;
          });
          else add(i,"reject_full",(_,x)=>{if(mutant==="consume_on_full"){x.phase="admitted";x.target=dst;}});
        }
        if(p.client===2)add(i,"finish",(_,x)=>{x.phase="done";});
      }
      if(p.phase==="admitted"&&s.fifo[0]===i)add(i,"commit",(t,x)=>{
        t.fifo.shift();x.server=x.target;x.phase="committed";
      });
      if(p.phase==="committed")add(i,"reply",(t,x)=>{
        if(mutant==="cross_session_reply"&&t.sessions[1-i].phase==="committed"){
          x=t.sessions[1-i];
        }
        x.client=x.server;x.target=null;x.phase="ready";
      });
      if(["ready","admitted","committed"].includes(p.phase))add(i,"abort",(t,x)=>{
        t.fifo=t.fifo.filter(j=>j!==i);x.phase="aborted";x.target=null;
      });
    }
    return out;
  }
  const todo=[{s:initial,trace:[]}],seen=new Set([key(initial)]);
  let edges=0;
  for(let j=0;j<todo.length;j++){
    const {s,trace}=todo[j];
    for(const {i,op,t} of successors(s)){
      edges++;
      const error=invariant(t) ||
        (key(s.sessions[1-i])!==key(t.sessions[1-i])?"cross-session interference":null) ||
        (op==="reject_full"&&key(s)!==key(t)?"rejection changes state":null);
      if(error)return {capacity,states:seen.size,edges,error,trace:[...trace,[i,op]]};
      if(!seen.has(key(t))){seen.add(key(t));todo.push({s:t,trace:[...trace,[i,op]]});}
    }
  }
  return {capacity,states:seen.size,edges,error:null};
}
test("two independent unary sessions on shared bounded FIFO",()=>{
  const cases=[1,2].map(cap=>checkSharedMailbox(cap));
  for(const c of cases){assert.equal(c.error,null);assert.ok(c.states>10);assert.ok(c.edges>c.states);}
  const controls=["advance_on_admit","consume_on_full","cross_session_reply"].map(m=>({mutant:m,...checkSharedMailbox(1,m)}));
  for(const c of controls)assert.ok(c.error&&c.trace.length,c.mutant+" must fail");
  console.log(JSON.stringify({scope:"finite two-session product; no runtime or liveness proof",cases,controls}));
});
