// Finite core Pattern lexical resolution model.
function run(){
  const names=["SomePattern","NonePattern","SomeType","NoneType","OkPattern","ErrPattern","OkType","ErrType"];
  const core=new Map(names.map(n=>[n,{category:"pattern",family:n.startsWith("Some")||n.startsWith("None")?"Option":"Result",kind:n.endsWith("Type")?"type":"variant",identity:n}]));
  const symbols=[undefined,{category:"value",identity:"local"},{category:"type",identity:"local"},{category:"pattern",identity:"local"}];
  let checks=0,cases=0,controls=0;const check=(x,m)=>{checks++;if(!x)throw Error(m);};
  // Independent contract: lexical lookup takes precedence, and a Pattern
  // denotes a compile-time predicate, not a value or a type object.
  function oracle(n,local,context){const b=local??core.get(n);if(!b)return "unresolved";return b.category===context?b.identity:"reject";}
  function lookup(n,local,context,mutant=""){const p=core.get(n);const b=mutant==="prefer-core"?(p??local):(local??p);if(!b)return "unresolved";if(mutant==="runtime-escape"&&b.category==="pattern"&&context==="value")return b.identity;if(mutant==="type-confusion"&&b.category==="pattern"&&context==="type")return b.identity;return b.category===context?b.identity:"reject";}
  for(const n of [...names,"Missing"])for(const local of symbols)for(const context of ["pattern","value","type"]){cases++;check(lookup(n,local,context)===oracle(n,local,context),"resolution");}
  for(const [m,n,l,c] of [["prefer-core","SomePattern",symbols[3],"pattern"],["runtime-escape","SomePattern",undefined,"value"],["type-confusion","SomeType",undefined,"type"]]){check(lookup(n,l,c,m)!==oracle(n,l,c),"undetected "+m);controls++;}
  return {cases,checks,controls,scope:"finite lexical category lookup; full resolver and linking not established"};
}
console.log(JSON.stringify(run()));
