// Finite, source-free ordered payload comparison reference.
function run(){
  // Finite oracle for the scalar-only tag-grouping refinement.
  const variants=["Some","None"],values=[-1,0,1,42],names=["a","b"];
  const predicates=[...values.map(value=>({kind:"literal",value})),...names.map(name=>({kind:"name",name}))];
  const arms=predicates.map((predicate,i)=>({tag:"Some",predicate,id:i+1}));
  const fallback={tag:"Some",predicate:null,id:100},none={tag:"None",predicate:null,id:200};
  function source(program,subject,env){
    const reads=[];
    for(const arm of program){
      if(arm.tag!==subject.tag)continue;
      if(arm.predicate){
        const p=arm.predicate;
        const value=p.kind==="name"?(reads.push(p.name),env[p.name]):p.value;
        if(value!==subject.value)continue;
      }
      return {id:arm.id,reads,capture:subject.tag==="Some"?subject.value:null};
    }
    throw Error("nonexhaustive");
  }
  function lowered(program,subject,env,mutant=""){
    const reads=[];
    const read=p=>p.kind==="name"?(reads.push(p.name),env[p.name]):p.value;
    if(mutant==="hoist")for(const arm of program)if(arm.predicate?.kind==="name")read(arm.predicate);
    const group=program.filter(a=>a.tag===subject.tag);
    const tail=group.at(-1);
    if(tail.predicate!==null)throw Error("missing unconditional fallback");
    let ordered=group.slice(0,-1);
    if(mutant==="sort")ordered=ordered.sort((a,b)=>Number(a.predicate.kind==="name")-Number(b.predicate.kind==="name"));
    for(const arm of ordered){
      const operand=read(arm.predicate);
      if(mutant==="double-read"&&arm.predicate.kind==="name")read(arm.predicate);
      if(operand===subject.value)return {id:arm.id,reads,capture:subject.value};
    }
    return {id:tail.id,reads,capture:subject.tag==="Some"?subject.value:null};
  }
  let programs=0,scenarios=0,checks=0;
  const check=(ok,msg)=>{checks++;if(!ok)throw Error(msg);};
  const permutations=[[]];
  for(const a of arms){permutations.push([a]);for(const b of arms){if(a===b)continue;permutations.push([a,b]);for(const c of arms)if(c!==a&&c!==b)permutations.push([a,b,c]);}}
  for(const seq of permutations){
    const base=[...seq,fallback];
    for(let i=0;i<=base.length;i++){
      const program=[...base.slice(0,i),none,...base.slice(i)];programs++;
      for(const a of values)for(const b of values)for(const tag of variants)for(const value of tag==="Some"?values:[null]){
        const subject={tag,value},env={a,b},want=source(program,subject,env),got=lowered(program,subject,env);scenarios++;
        check(got.id===want.id,"priority");check(JSON.stringify(got.reads)===JSON.stringify(want.reads),"read trace");check(got.capture===want.capture,"actual projection");
      }
    }
  }
  const p=[arms.find(a=>a.predicate.kind==="name"),arms.find(a=>a.predicate.value===42),fallback,none],e={a:42,b:0};
  const controls=[["sort",{tag:"Some",value:42}],["hoist",{tag:"None",value:null}],["double-read",{tag:"Some",value:42}]];
  for(const [mutant,s] of controls)check(JSON.stringify(source(p,s,e))!==JSON.stringify(lowered(p,s,e,mutant)),"undetected mutant "+mutant);
  return {programs,scenarios,checks,detectedControls:controls.length,scope:"finite scalar tag-grouping and ordered equality refinement; no production ownership or arbitrary expressions"};
}
console.log(JSON.stringify(run()));
