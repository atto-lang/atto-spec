// Source-free finite specialization model.
function run(){
  const tags=["Some","None","Ok","Err"],family=t=>tags.indexOf(t)<2?"Option":"Result";
  const domains=["Option","Result"];
  const subsets=Array.from({length:15},(_,i)=>tags.filter((_,j)=>((i+1)>>j)&1));
  let programs=0,scenarios=0,checks=0,controls=0;
  const check=(ok,m)=>{checks++;if(!ok)throw Error(m);};
  // A declaration may mention alternatives in several nominal families,
  // but a particular arm must still match something in its subject domain.
  function source(arms,domain,tag){
    for(let i=0;i<arms.length;i++)if(arms[i].some(t=>family(t)===domain&&t===tag))return i;
    return -1;
  }
  function specialize(arms,domain,mutant=""){
    const applicable=arms.map(a=>a.filter(t=>mutant==="ignore-family"||family(t)===domain));
    if(mutant!=="drop-impossible"&&applicable.some(a=>a.length===0))return null;
    const map=new Map();
    for(const [i,group] of applicable.entries())for(const t of group){
      const key=mutant==="raw-tag"?tags.indexOf(t)%2:t;
      if(map.has(key))return null;
      map.set(key,i);
    }
    if(mutant!=="skip-coverage"&&tags.filter(t=>family(t)===domain).some(t=>!map.has(mutant==="raw-tag"?tags.indexOf(t)%2:t)))return null;
    return map;
  }
  for(const a of subsets)for(const b of [null,...subsets])for(const c of [null,...subsets]){
    const arms=[a,...(b?[b]:[]),...(c?[c]:[])];programs++;
    for(const domain of domains){
      const allowed=tags.filter(t=>family(t)===domain);
      const admissible=arms.every(a=>a.some(t=>family(t)===domain))&&allowed.every(t=>arms.filter(a=>a.includes(t)).length===1);
      const plan=specialize(arms,domain);
      check(Boolean(plan)===admissible,"admission");
      for(const t of allowed){scenarios++;if(plan)check(plan.get(t)===source(arms,domain,t),"priority");}
    }
  }
  for(const [arms,domain,mutant] of [
    [[["Some"],["None"],["Err"]],"Option","drop-impossible"],
    [[["Some"]],"Option","skip-coverage"],
    [[["Some","Ok"],["None","Err"]],"Option","ignore-family"],
  ]){
    const a=specialize(arms,domain),b=specialize(arms,domain,mutant);
    check(JSON.stringify(a?[...a]:null)!==JSON.stringify(b?[...b]:null),"undetected "+mutant);controls++;
  }
  return {programs,scenarios,checks,controls,scope:"finite compile-time nominal family specialization; not general union types or production refinement"};
}
console.log(JSON.stringify(run()));
