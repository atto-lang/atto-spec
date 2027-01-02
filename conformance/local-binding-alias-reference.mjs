// Bounded local-binding permission reference; not parser or compiler evidence.
// State assumptions: one binding, one operation, boolean authority/loan/isolation/initializer outcomes.
function verify() {
  const spellings = [
    ["const",0,0,0],["@",0,0,0],["@ ",0,0,0],
    ["const mut",0,1,0],["@mut",0,1,0],["@ mut",0,1,0],
    ["val",0,1,0],["val mut",0,1,1],["let",1,0,0],["let mut",1,1,0]
  ];
  function normalize(s) {
    if (s === "val mut") return {root:false,interior:true,warnings:1};
    if (s === "val") return {root:false,interior:true,warnings:0};
    const k=s.trim().replace(/^@\s*/, "const ").trim();
    return {root:k.startsWith("let"),interior:k.endsWith(" mut"),warnings:0};
  }
  function run(p, x) {
    const out={initialized: false, evaluations:1, root:0, interior:0, warnings:p.warnings, accepted:false};
    if (!x.initOk) return out;
    out.initialized=true;
    if (x.op==="read") out.accepted=x.live&&x.isolated;
    if (x.op==="root") out.accepted=p.root&&x.live&&x.isolated&&!x.loan&&x.rhsOk;
    if (x.op==="interior") out.accepted=p.interior&&x.composite&&x.live&&x.isolated&&x.exclusive&&!x.loan&&x.rhsOk;
    if (out.accepted&&x.op==="root") out.root=1;
    if (out.accepted&&x.op==="interior") out.interior=1;
    return out;
  }
  const cases=[];
  for(let mask=0;mask<128;mask++){
    const [initOk,live,isolated,loan,rhsOk,composite,exclusive]=Array.from({length:7},(_,i)=>Boolean(mask&(1<<i)));
    for(const op of ["read","root","interior"]) cases.push({initOk,live,isolated,loan,rhsOk,composite,exclusive,op});
  }
  let checks=0;
  const eq=(a,b,msg)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg);};
  function oracle(row,x){
    const [,root,interior,warnings]=row;
    const allowed = Boolean(x.initOk && x.live && x.isolated && (
      x.op==="read" || (x.rhsOk && !x.loan && (
        (x.op==="root"&&root) || (x.op==="interior"&&interior&&x.composite&&x.exclusive)))));
    return {initialized:x.initOk,evaluations:1,root:+(allowed&&x.op==="root"),interior:+(allowed&&x.op==="interior"),warnings,accepted:allowed};
  }
  for(const row of spellings) for(const x of cases) eq(run(normalize(row[0]),x),oracle(row,x),row[0]+JSON.stringify(x));
  for(const x of cases) for(const s of ["@mut","@ mut","val","val mut"]){
    const a=run(normalize(s),x), b=run(normalize("const mut"),x);
    eq({...a,warnings:0},b,"alias refinement "+s);
  }
  const x={initOk:true,live:true,isolated:true,loan:false,rhsOk:true,composite:true,exclusive:true,op:"root"};
  const controls=[
    [run({...normalize("val"),root:true},x),oracle(spellings[6],x)],
    [run({...normalize("val"),interior:false},{...x,op:"interior"}),oracle(spellings[6],{...x,op:"interior"})],
    [run({...normalize("val mut"),warnings:0},x),oracle(spellings[7],x)],
    [run(normalize("val"),{...x,op:"interior",loan:false}),oracle(spellings[6],{...x,op:"interior",loan:true})],
    [run(normalize("val"),{...x,op:"interior",isolated:true}),oracle(spellings[6],{...x,op:"interior",isolated:false})],
    [{...run(normalize("val"),x),evaluations:2},oracle(spellings[6],x)]
  ];
  for(const [bad,good] of controls)eq(JSON.stringify(bad)!==JSON.stringify(good),true,"undetected defect");
  return {status:"MODEL_ONLY",spellings:spellings.length,states:cases.length,checks,controls:controls.length};
}
console.log(JSON.stringify(verify()));
