// MODEL_ONLY: two slots, two non-reusable generations, one pin per slot, one-unit allocations. Atomic abstract transitions; no fairness, actual pointer or runtime refinement proof.
function suite(){
  const ops=["reserve","commit","fail","cancel","free","pin","unpin","stop"];
  const actions=[["stop",0,0]];
  for(let i=0;i<2;i++){actions.push(["reserve",i,0]);for(let g=1;g<=2;g++)for(const op of ops.slice(1,-1))actions.push([op,i,g]);}
  function explore(mut=""){
    // state: [generation, phase, pin]; phase 0 empty,1 pending,2 cancelled pending,3 live,4 retiring.
    const initial={open:true,charge:0,slots:[[0,0,0],[0,0,0]]};
    const key=JSON.stringify, q=[initial], seen=new Set([key(initial)]);
    let edges=0,admitted=0,denied=0,stale=0;
    for(let j=0;j<q.length;j++)for(const [op,i,g] of actions){
      const s=q[j], t={open:s.open,charge:s.charge,slots:s.slots.map(x=>x.slice())};
      const [gen,p,pin]=s.slots[i], v=t.slots[i];let ok=false;
      const auth=g===gen||mut==="stale";
      if(op==="reserve"&&s.open&&p===0&&s.charge<2&&(gen<2||mut==="wrap")){
        v[0]=gen===2?1:gen+1;v[1]=1;t.charge++;ok=true;
      }
      if(op==="commit"&&auth&&(p===1||p===2)){
        v[1]=p===2?4:3;if(mut==="late-publish")v[1]=3;ok=true;
      }
      if(op==="fail"&&auth&&(p===1||p===2)){v[1]=0;t.charge--;ok=true;}
      if(op==="cancel"&&auth&&(p===1||p===3)){
        v[1]=p===1?2:4;if(mut==="early-debit")t.charge--;ok=true;
      }
      if(op==="free"&&auth&&p===4&&(pin===0||mut==="free-pinned")){v[1]=0;t.charge--;ok=true;}
      if(op==="pin"&&auth&&s.open&&p===3&&pin===0){v[2]=1;ok=true;}
      if(op==="unpin"&&auth&&(p===3||p===4)&&pin===1){v[2]=0;ok=true;}
      if(op==="stop"&&s.open){t.open=false;for(const x of t.slots){if(x[1]===1)x[1]=2;if(x[1]===3)x[1]=4;}ok=true;}
      if(op!=="stop"&&op!=="reserve"&&g!==gen)stale++;
      edges++;ok?admitted++:denied++;
      const bad=(!ok&&key(s)!==key(t))?"denial mutation":ok&&op!=="stop"&&op!=="reserve"&&g!==gen?"stale receipt":v[0]<gen?"generation reuse":t.charge!==t.slots.filter(x=>x[1]!==0).length||t.charge<0||t.charge>2?"charge conservation":t.slots.some(x=>x[2]&&x[1]!==3&&x[1]!==4)?"pin lost":(!t.open&&t.slots.some(x=>x[1]===1||x[1]===3))||(ok&&op==="commit"&&p===2&&v[1]!==4)?"late publication":null;
      if(bad)return {bad,op:[op,i,g],states:seen.size,edges};
      const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
    }
    return {states:seen.size,edges,admitted,denied,stale};
  }
  const baseline=explore();if(baseline.bad||!baseline.stale)throw Error(JSON.stringify(baseline));
  const mutations=["stale","wrap","late-publish","early-debit","free-pinned"].map(m=>({m,...explore(m)}));
  if(mutations.some(m=>!m.bad))throw Error("mutation survived");
  return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
