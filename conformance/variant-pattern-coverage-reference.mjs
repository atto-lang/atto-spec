// Source-free finite closed-variant Pattern coverage oracle.
function verify(){
  const families={Option:["Some","None"],Result:["Ok","Err"]};
  const descriptors=Object.entries(families).flatMap(([family,tags])=>tags.flatMap(tag=>["variant","type"].map(kind=>({family,tag,kind}))));
  const cases=[];for(const a of descriptors){cases.push([a]);for(const b of descriptors)cases.push([a,b]);}
  let checks=0,scenarios=0;const assert=(p,m)=>{checks++;if(!p)throw Error(m);};
  function plan(domain,arms,typeOnly=false){
    const tags=families[domain],seen=new Set();
    for(const a of arms){if(a.family!==domain||!tags.includes(a.tag)||(typeOnly&&a.kind!=="type")||seen.has(a.tag))return null;seen.add(a.tag);}
    return seen.size===tags.length?new Map(arms.map((a,i)=>[a.tag,i])):null;
  }
  for(const domain of Object.keys(families))for(const arms of cases)for(const typeOnly of [false,true]){
    scenarios++;const p=plan(domain,arms,typeOnly);
    const valid=arms.every(a=>a.family===domain&&(!typeOnly||a.kind==="type"))&&families[domain].every(t=>arms.filter(a=>a.tag===t).length===1);
    assert(Boolean(p)===valid,"coverage");
    if(p)for(const tag of families[domain])for(const payload of [-1,0,42])assert(p.get(tag)===arms.findIndex(a=>a.family===domain&&a.tag===tag),"dispatch "+payload);
  }
  // Negative controls: equal numeric tag indices in different families, and
  // the same variant domain described by different semantic node kinds.
  const x={family:"Option",tag:"Some",kind:"variant"},y={family:"Result",tag:"Ok",kind:"type"};
  assert(plan("Option",[x,y])===null,"nominal isolation");
  assert(plan("Option",[x,{...x,kind:"type"}])===null,"duplicate semantic coverage");
  assert(plan("Option",[x,{family:"Option",tag:"None",kind:"type"}],true)===null,"type-only membership");
  return {checks,scenarios,descriptors:descriptors.length,scope:"finite closed two-variant domain; not parser or compiler refinement"};
}
console.log(JSON.stringify(verify()));
