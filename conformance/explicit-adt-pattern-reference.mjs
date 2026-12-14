// Source-free finite reference. Run with node conformance/explicit-adt-pattern-reference.mjs
function run() {
  // Finite abstract reference, not an Atto parser or compiler refinement.
  const A=(tag,...fields)=>({tag,fields});
  const V=(tag,...fields)=>({kind:"variant",tag,fields});
  const L=value=>({kind:"literal",value});
  const N=name=>({kind:"name",name});
  const C=(child,name,qual="default")=>({kind:"capture",child,name,qual});
  const W={kind:"wildcard"};
  const eq=(a,b)=>typeof a==="object"&&a!==null&&typeof b==="object"&&b!==null?
    (a.tag===b.tag&&a.fields.length===b.fields.length&&a.fields.every((x,i)=>eq(x,b.fields[i]))):Object.is(a,b);
  function match(p,s,env,guard=true,mutant="") {
    const reads=[],staged=new Map(),published=new Map();
    function visit(p,s) {
      switch(p.kind) {
        case "wildcard":return true;
        case "literal":return eq(s,p.value);
        case "name":if(!Object.hasOwn(env,p.name))throw Error("unknown name");reads.push(p.name);return eq(s,env[p.name]);
        case "variant":
          if(!s||typeof s!=="object"||s.fields.length!==p.fields.length||s.tag!==p.tag) {
            if(mutant==="wrong-tag-read"&&p.fields[0]?.kind==="name")reads.push(p.fields[0].name);
            return false;
          }
          return p.fields.every((x,i)=>visit(x,s.fields[i]));
        case "capture":{
          if(staged.has(p.name))throw Error("duplicate binder");
          if(mutant==="skip-constraint"||visit(p.child,s)){
            const value=mutant==="capture-comparator"&&p.child.kind==="name"?env[p.child.name]:s;
            staged.set(p.name,{value,qual:p.qual==="@"?"const":p.qual});
            if(mutant==="early-publish")published.set(p.name,staged.get(p.name));
            return true;
          }
          return false;
        }
        default:throw Error("unknown node");
      }
    }
    const ok=visit(p,s)&&guard;
    if(ok)for(const [k,v] of staged)published.set(k,v);
    return {ok,reads,published};
  }
  const values=[-1,0,1,42];
  const subjects=[A("None"),...values.flatMap(x=>[A("Some",A("Ok",x)),A("Some",A("Err",x)),A("Some",x)]),A("Some",A("None"))];
  let cases=0;
  const assert=(b,msg)=>{if(!b)throw Error(msg);cases++;};
  for(const s of subjects)for(const expected of values)for(const guard of [false,true])for(const qualifier of ["default","mut","const","@"]){
    const leaf=C(N("expected"),"v",qualifier),p=V("Some",V("Ok",leaf));
    const r=match(p,s,{expected},guard);
    const tag=s.tag==="Some"&&s.fields[0]?.tag==="Ok";
    const predicate=tag&&Object.is(s.fields[0].fields[0],expected);
    assert(r.ok===(predicate&&guard),"predicate or guard");
    assert(r.reads.length===(tag?1:0),"read once / tag order");
    assert(r.published.size===(r.ok?1:0),"publication");
    if(r.ok){assert(r.published.get("v").value===s.fields[0].fields[0],"actual projection");assert(r.published.get("v").qual===(qualifier==="@"?"const":qualifier),"qualifier");}
    const a=match(V("Some",V("Ok",C(W,"v",qualifier))),s,{},guard);
    assert(a.ok===(tag&&guard),"wildcard coverage");
    const b=match(V("Some",V("Ok",C(L(expected),"v",qualifier))),s,{},guard);
    assert(b.ok===r.ok,"constant/runtime same value");
  }
  for(const n of values){
    const actual=A("Ok",n),expected=A("Ok",n);
    const r=match(V("Some",C(N("expected"),"v")),A("Some",actual),{expected});
    assert(r.ok&&r.published.get("v").value===actual&&actual!==expected,"actual object identity");
    const a=match(V("Some",V("Ok",C(L(n),"v"))),A("Some",actual),{});
    const b=match(V("Some",C(V("Ok",L(n)),"v")),A("Some",actual),{});
    assert(a.published.get("v").value===n&&b.published.get("v").value===actual,"capture level");
  }
  // Failure after a successful earlier sibling, and after a failed guard.
  const pair=V("Pair",C(W,"x"),L(42));
  for(const x of values)for(const y of values)for(const g of [false,true]){
    const r=match(pair,A("Pair",x,y),{},g);
    assert(r.ok===(y===42&&g)&&r.published.size===(r.ok?1:0),"transactional sibling");
  }
  // Explicit negative controls must expose each defect.
  const mutants=[
    ["wrong-tag-read",V("Some",N("expected")),A("None"),{expected:42},true,r=>r.reads.length!==0],
    ["skip-constraint",C(L(42),"v"),43,{},true,r=>r.ok],
    ["early-publish",C(W,"v"),42,{},false,r=>r.published.size!==0],
    ["capture-comparator",C(N("expected"),"v"),A("Ok",42),{expected:A("Ok",42)},true,r=>r.published.get("v").value!==r.actual]
  ];
  for(const [name,p,s,e,g,detected] of mutants){const r=match(p,s,e,g,name);r.actual=s;assert(detected(r),"undetected mutant "+name);}
  return {assertions:cases,subjects:subjects.length,operandValues:values.length,mutantsDetected:mutants.length,scope:"finite abstract pattern semantics; no parser/compiler/guest/ownership refinement"};
}
console.log(JSON.stringify(run()));
