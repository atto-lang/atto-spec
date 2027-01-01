// Declared complete-cost model, not compiler evidence. All event and
// terminator costs positive, bounded u8 domain for overflow tests.
function verify() {
  const assert=(x,m)=>{if(!x)throw Error(m)};
  const expected=["acquire","branch","left","left_jump","right","right_jump","release"];
  function estimate(rows,mode="strict"){
    const costs=new Map();
    for(const [id,cost] of rows){
      if(!expected.includes(id)||costs.has(id)||!Number.isInteger(cost)||cost<=0||cost>255)return null;
      costs.set(id,cost);
    }
    if(costs.size!==expected.length)return null;
    const c=id=>costs.get(id);
    const total=c("acquire")+(mode==="omitTerminator"?0:c("branch"))+
      Math.max(c("left")+(mode==="omitTerminator"?0:c("left_jump")),
               c("right")+(mode==="omitTerminator"?0:c("right_jump")))+
      (mode==="omitRelease"?0:c("release"));
    if(mode==="wrap")return total%256;
    return total<=255?total:null;
  }
  let cases=0,accepted=0,overflow=0,checks=0,invalid=0;
  const mutants={omitTerminator:0,omitRelease:0,wrap:0};
  for(let k=0;k<4**expected.length;k++){
    let x=k;const costs=expected.map(id=>{const v=[1,2,64,255][x%4];x=Math.floor(x/4);return [id,v]});
    const m=new Map(costs);
    const paths=[
      ["acquire","branch","left","left_jump","release"],
      ["acquire","branch","right","right_jump","release"]
    ];
    const exact=Math.max(...paths.map(p=>p.reduce((a,id)=>a+m.get(id),0)));
    const oracle=exact<=255?exact:null;
    assert(estimate(costs)===oracle,"path oracle");
    assert(estimate([...costs].reverse())===oracle,"row order");
    for(const mode of Object.keys(mutants))if(estimate(costs,mode)!==oracle)mutants[mode]++;
    if(oracle===null)overflow++;else accepted++;
    cases++;checks+=2;
  }
  const positive=expected.map(id=>[id,1]);
  for(let i=0;i<expected.length;i++){
    const omitted=positive.filter((_,j)=>j!==i);
    const duplicate=[...positive,positive[i]];
    const zero=positive.map((r,j)=>j===i?[r[0],0]:r);
    const unknown=positive.map((r,j)=>j===i?["unknown",1]:r);
    for(const input of [omitted,duplicate,zero,unknown]){
      assert(estimate(input)===null,"invalid cost census");
      invalid++;
    }
  }
  assert(Object.values(mutants).every(x=>x>0),"mutant survived");
  return {scope:"DECLARED_COST_CENSUS_DIAMOND_ONLY",cases,accepted,overflow,checks,invalid,mutants};
}
console.log(JSON.stringify(verify()));
