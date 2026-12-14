// Finite lexical-boundary model; no compiler correctness claim.
const gaps=[""," ","\t","/*c*/","\n","/*\n*/","\n          "];
const signs=["-","+","--","++","!"];
const literals=["0","5","9223372036854775808","1.25","x","(5)"];
const advance=(p,s)=>{for(const c of s){if(c==="\n"){p={line:p.line+1,col:1};}else p={line:p.line,col:p.col+1};}return p;};
function spec(g1,s,g2,l){return g1.length>0&&!g1.includes("\n")&&["-","+"].includes(s)&&g2===""&&/^[0-9]/.test(l);}
function candidate(g1,s,g2,l,mutant=""){
 const member={line:1,col:5},end=advance(member,"call"),sign=advance(end,g1),operand=advance(sign,s+g2);
 return (mutant==="cross-line"||sign.line===member.line)&&sign.col>end.col&&
  ["-","+"].includes(s)&&(mutant==="skip-adjacency"||operand.line===sign.line&&operand.col===sign.col+1)&&
  (mutant==="any-operand"||/^[0-9]/.test(l));
}
let checked=0,admitted=0;const mutants={"cross-line":0,"skip-adjacency":0,"any-operand":0};
for(const g1 of gaps)for(const s of signs)for(const g2 of gaps)for(const l of literals){
 const expected=spec(g1,s,g2,l);
 if(candidate(g1,s,g2,l)!==expected)throw Error(JSON.stringify({g1,s,g2,l}));
 checked++;if(expected)admitted++;
 for(const m in mutants)if(candidate(g1,s,g2,l,m)!==expected)mutants[m]++;
}
if(Object.values(mutants).some(n=>!n))throw Error("weak mutation model");
const result={checked,admitted,rejected:checked-admitted,mutants};
console.log(JSON.stringify(result));
