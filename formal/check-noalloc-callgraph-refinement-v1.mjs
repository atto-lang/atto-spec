// Bounded three-function abstract call graph refinement; not a compiler or allocator proof.
// Local eligibility is an assumption; all edges are known static direct calls.
// Cyclic graphs are conservatively rejected, even when actual recursion is bounded.
function checkCallGraph() {
 const N=3,all=Array.from({length:N},(_,i)=>i);
 const mutations=["assume-cycles","ignore-local-effect","any-callee","single-pass","skip-last-function"];
 const killed=Object.fromEntries(mutations.map(x=>[x,0]));
 let graphs=0,checks=0,certified=0,rejected=0;
 for(let edges=0;edges<2**(N*N);edges++)for(let safe=0;safe<2**N;safe++){
  const adj=all.map(i=>all.filter(j=>edges&(1<<(i*N+j))));
  const local=all.map(i=>!!(safe&(1<<i)));
  // Independent reference: each root's transitive closure must be locally
  // eligible and acyclic. Recursion is deliberately outside this profile.
  function visit(i,path){
   if(!local[i]||path.includes(i))return false;
   return adj[i].every(j=>visit(j,[...path,i]));
  }
  const expected=all.map(i=>visit(i,[]));
  function lower(m=""){
   const p=all.map(()=>m==="assume-cycles");
   for(let pass=0;pass<(m==="single-pass"?1:N);pass++){
    let changed=false;
    for(const i of all){
     if(m==="skip-last-function"&&i===N-1)continue;
     const callees=adj[i],eligible=m==="any-callee"?(callees.length===0||callees.some(j=>p[j])):callees.every(j=>p[j]);
     if(!p[i]&&(local[i]||m==="ignore-local-effect")&&eligible){p[i]=true;changed=true;}
    }
    if(!changed)break;
   }
   return p;
  }
  const got=lower();
  if(JSON.stringify(expected)!==JSON.stringify(got))throw Error(JSON.stringify({edges,safe,expected,got}));
  for(const i of all){checks++;if(got[i])certified++;else rejected++;}
  for(const m of mutations){const got=lower(m);for(const i of all)if(got[i]!==expected[i])killed[m]++;}
  graphs++;
 }
 if(Object.values(killed).some(x=>x===0))throw Error("surviving mutant");
 return {graphs,checks,certified,rejected,killed};
}
console.log(JSON.stringify(checkCallGraph()));
