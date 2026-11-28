// Reduced candidate grammar, host-only. No lexer or compiler proof.
function verify(){
 const grammar={
 E:[["id"],["num"],["(","E",")"],["{","F","}"],[".","{","O","}"],["{","|","O","|","}"],["(","F",")"],["(",":",")"],["(",":",",","NF",")"],["{","M","}"],["{","}"]],
 O:[[],["F"]],
 F:[["I"],["I",",","F"]],
 NF:[["NI"],["NI",",","NF"]],
 NI:[["I"],["id"]],
 I:[[":","id"],["id",":","E"],["id","=","E"]],
 M:[["J"],["J",",","M"]],
 J:[["str","=>","E"]],
 A:[["E"],["E",",","A"]],
 C:[["id","(",")"],["id","(","A",")"]]
 };
 function derive(g,limit){
  const memo=new Map();
  function d(sym,n){
   const key=sym+"/"+n;if(memo.has(key))return memo.get(key);
   const out=new Map();memo.set(key,out);
   if(!Object.hasOwn(g,sym)){if(n===1)out.set(sym,1);return out;}
   function seq(rhs,i,remaining,parts,mult){
    if(i===rhs.length){if(remaining===0){const k=parts.filter(Boolean).join(" ");out.set(k,Math.min(2,(out.get(k)||0)+mult));}return;}
    const atom=rhs[i];for(let size=0;size<=remaining;size++){
     for(const [s,c] of d(atom,size))seq(rhs,i+1,remaining-size,[...parts,s],Math.min(2,mult*c));
    }
   }
   for(const rhs of g[sym])seq(rhs,0,n,[],1);
   return out;
  }
  const totals={};for(const sym of ["E","C"]){let count=0,ambiguous=0;for(let n=0;n<=limit;n++){const m=d(sym,n);count+=m.size;ambiguous+=[...m.values()].filter(v=>v>1).length;}totals[sym]={count,ambiguous};}
  return {d,totals};
 }
 const ok=(v,msg)=>{if(!v)throw Error(msg)};
 const base=derive(grammar,10);
 ok(base.totals.E.ambiguous===0&&base.totals.C.ambiguous===0,"grammar overlap");
 const vectors=[
 ["E","{ : id }",true],["E","{ : id , : id }",true],
 ["E",". { : id }",true],["E","{ | : id | }",true],
 ["E","( : id )",true],["E","( : , : id )",true],["E","( : , id )",true],["E","( : , id , : id )",true],["E","( : , id , id = num )",true],["E","( : , num )",false],["C","id ( ( : , id ) )",true],
 ["E","( : )",true],["E","( : , )",false],["E",": id",false],
 ["E","{ id : : id }",false],["E","{ id : ( : id ) }",true],
 ["E","{ id : { : id } }",true],["E","{ str => id }",true],
 ["E","{ : id , str => id }",false],
 ["C","id ( id , { : id } , { : id , : id } )",true],
 ["C","id ( : id )",false],["C","id ( ( : id ) )",true],
 ["E","( : id , : id )",true],["E","{ id : id }",true]];
 for(const [sym,s,want] of vectors){const n=s.split(" ").length;const result=base.d(sym,n).get(s)||0;ok(result===Number(want),s);}
 const mutant={...grammar,E:[...grammar.E,[":","id"]]};
 const bad=derive(mutant,7);ok(bad.d("E",4).get("( : id )")===2,"missing ambiguity witness");
 // Abstract normalized key = identifier-domain admission, not key rewriting.
 const id=/^[A-Za-z_][A-Za-z0-9_]*$/;
 const keys=["x","X","first-name"," first ","é","e\u0301","return"];
 const reserved=new Set(["return"]);let domainChecks=0;
 for(const k of keys){const normal=id.test(k)&&!reserved.has(k);ok(normal===["x","X"].includes(k),"key domain");domainChecks++;}
 // A capture always stores the whole value, even if it is a Pair.
 const pair={key:"p",value:5};const env={v:{x:5},p:pair};
 const capture=(name)=>({[name]:env[name]});
 const markedBare=(name)=>capture(name);
 ok(markedBare("p").p===pair,"bare identifier in marked record must preserve whole Pair");
 ok(markedBare("v").v===env.v,"marked identifier capture preserves identity");
 ok(capture("p").p===pair,"capture must not collapse pair");
 ok(capture("v").v===env.v,"capture evaluates whole binding");
 ok(({v:capture("v")}).v.v.x===5,"nested capture adds a layer");
 return {derivations:base.totals,controls:vectors.length,keyDomainChecks:domainChecks,mutantAmbiguity:"( : id )",valueChecks:5};
}
console.log(JSON.stringify(verify(),null,2));
