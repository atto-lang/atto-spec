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
