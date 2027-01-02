// Source-free finite ownership/capture oracle. Run with node.
function run() {
  // Deliberately finite reference: three owned leaves, hierarchical projections,
  // move/shared/exclusive capture plans, staged guards and deterministic cleanup.
  const paths=[{name:"root",mask:7},{name:"pair",mask:3},{name:"left",mask:1},{name:"right",mask:2},{name:"sibling",mask:4}];
  const modes=["move","read","write"];
  const candidates=paths.flatMap(p=>modes.map(mode=>({...p,mode})));
  const leaves=[1,2,4];
  let assertions=0,plans=0,accepted=0,rejected=0,scenarios=0;
  const check=(ok,msg)=>{assertions++;if(!ok)throw Error(msg);};
  // Independent leaf-local oracle: overlapping captures are legal only if
  // all captures of the leaf are shared reads.
  const admissible=plan=>leaves.every(bit=>{const c=plan.filter(x=>x.mask&bit);return c.length<=1||c.every(x=>x.mode==="read");});
  function execute(plan,available,matched,guard,exit,mutant="") {
    let owned=available,staged=[],published=[],readLoans=[0,0,0],writeLoans=[0,0,0],drops=[0,0,0];
    const snapshot=()=>({owned,staged:staged.length,published:published.length,readLoans:[...readLoans],writeLoans:[...writeLoans],drops:[...drops]});
    function visit(mask,fn){leaves.forEach((bit,i)=>{if(mask&bit)fn(i,bit);});}
    function release(c){if(c.mode!=="move")visit(c.mask,i=>{if(c.mode==="read")readLoans[i]--;else writeLoans[i]--;});}
    function reject(){for(const c of staged)release(c);staged=[];return {status:"reject",atDecision:snapshot(),final:snapshot()};}
    if(!matched)return {status:"no_match",atDecision:snapshot(),final:snapshot()};
    for(const c of plan) {
      if((owned&c.mask)!==c.mask)return reject();
      // Pairwise admission independent from leaf-local oracle above.
      if(mutant!=="overlap"&&staged.some(old=>(old.mask&c.mask)!==0&&(old.mode!=="read"||c.mode!=="read")))return reject();
      staged.push(c);
      if(c.mode==="read")visit(c.mask,i=>readLoans[i]++);
      if(c.mode==="write")visit(c.mask,i=>writeLoans[i]++);
      if(mutant==="eager-move"&&c.mode==="move")owned&=~c.mask;
    }
    if(!guard) {
      if(mutant!=="leaked-loan")for(const c of staged)release(c);
      if(mutant==="publish-failed")published=[...staged];
      staged=[];
      return {status:"no_match",atDecision:snapshot(),final:snapshot()};
    }
    for(const c of staged)if(c.mode==="move")owned&=~c.mask;
    published=[...staged];staged=[];
    const atDecision=snapshot();
    // The same ownership cleanup is required on normal return, throw and cancellation.
    if(exit!=="return"&&exit!=="throw"&&exit!=="cancel")throw Error("unknown exit");
    for(const c of published){
      if(c.mode==="move")visit(c.mask,i=>drops[i]++);
      else release(c);
    }
    if(mutant==="double-drop")for(const c of published)if(c.mode==="move")visit(c.mask,i=>drops[i]++);
    published=[];
    // End of enclosing subject lifetime: clean up still-owned leaves.
    visit(owned,i=>drops[i]++);owned=0;
    return {status:"match",atDecision,final:snapshot()};
  }
  const allPlans=[[]];
  for(const a of candidates){allPlans.push([a]);for(const b of candidates){allPlans.push([a,b]);for(const c of candidates)allPlans.push([a,b,c]);}}
  for(const plan of allPlans){
    plans++;
    const valid=admissible(plan);
    for(let available=0;available<8;available++){
      const possible=valid&&plan.every(c=>(available&c.mask)===c.mask);
      if(possible)accepted++;else rejected++;
      for(const matched of [false,true])for(const guard of [false,true])for(const exit of ["return","throw","cancel"]){
        scenarios++;
        const r=execute(plan,available,matched,guard,exit),d=r.atDecision,f=r.final;
        const want=!matched?"no_match":!possible?"reject":!guard?"no_match":"match";
        check(r.status===want,"admission mismatch");
        check(d.readLoans.every(x=>x>=0)&&d.writeLoans.every(x=>x>=0),"negative loan");
        if(want!=="match"){
          check(d.owned===available&&d.published===0&&d.staged===0,"failed capture publication/ownership");
          check(d.readLoans.every(x=>x===0)&&d.writeLoans.every(x=>x===0)&&d.drops.every(x=>x===0),"failure cleanup");
        }else{
          const moved=plan.filter(c=>c.mode==="move").reduce((a,c)=>a|c.mask,0);
          check(d.owned===(available&~moved)&&d.published===plan.length&&d.staged===0,"commit");
          check(leaves.every((bit,i)=>d.writeLoans[i]<=1&&(!d.writeLoans[i]||!d.readLoans[i])&&(!(moved&bit)||(!d.writeLoans[i]&&!d.readLoans[i]))),"exclusive authority");
          check(f.owned===0&&f.staged===0&&f.published===0&&f.readLoans.every(x=>x===0)&&f.writeLoans.every(x=>x===0),"terminal cleanup");
          check(leaves.every((bit,i)=>f.drops[i]===((available&bit)?1:0)),"exactly-once drop");
        }
      }
    }
  }
  const root=candidates.find(x=>x.name==="root"&&x.mode==="move");
  const leftMove=candidates.find(x=>x.name==="left"&&x.mode==="move");
  const leftRead=candidates.find(x=>x.name==="left"&&x.mode==="read");
  const leftWrite=candidates.find(x=>x.name==="left"&&x.mode==="write");
  const tests=[
    ["overlap",[root,leftMove],true,r=>r.status==="match"],
    ["overlap",[leftRead,leftWrite],true,r=>r.status==="match"&&r.atDecision.readLoans[0]===1&&r.atDecision.writeLoans[0]===1],
    ["eager-move",[leftMove],false,r=>r.final.owned!==7],
    ["leaked-loan",[leftRead],false,r=>r.final.readLoans[0]!==0],
    ["publish-failed",[leftRead],false,r=>r.final.published!==0],
    ["double-drop",[leftMove],true,r=>r.final.drops[0]!==1]
  ];
  for(const [mutant,plan,guard,detect] of tests)check(detect(execute(plan,7,true,guard,"throw",mutant)),"mutant survived "+mutant);
  return {assertions,plans,availabilityPlans:accepted+rejected,accepted,rejected,scenarios,defectControls:tests.length,scope:"finite three-leaf ownership transition model; no production refinement"};
}
console.log(JSON.stringify(run()));
