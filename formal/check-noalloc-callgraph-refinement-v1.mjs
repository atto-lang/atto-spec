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
const threeNode = checkCallGraph();

 // Independent four-node strengthening: rank is the minimum synchronous
 // certification round, equivalently longest locally safe acyclic call path.
 // This is still a finite abstract graph, not production IR.
function checkFourNodeRanks() {
 const N=4, full=15, rank=new Uint8Array(N), expected=new Uint8Array(N);
 const adj=new Uint8Array(N), wrongRank=new Uint8Array(N);
 let graphs=0,checks=0,certified=0,rejected=0,rankSum=0;
 const killed={seedCycles:0,ignoreLocal:0,oneRound:0,flattenRanks:0,globalPoison:0};
 function depth(i,path,safe) {
  const bit=1<<i;
  if(!(safe&bit)||(path&bit))return 0;
  let max=0;
  for(let j=0;j<N;j++)if(adj[i]&(1<<j)){
   const d=depth(j,path|bit,safe);
   if(d===0)return 0;
   if(d>max)max=d;
  }
  return max+1;
 }
 function certify(safe,out,mode=0) {
  out.fill(0);
  let known=mode===1?full:0;
  if(mode===1)out.fill(1);
  for(let round=1;round<=(mode===3?1:N);round++){
   let next=known;
   for(let i=0;i<N;i++){
    const bit=1<<i;
    if(!(known&bit)&&(mode===2||(safe&bit))&&(adj[i]&~known)===0){
     out[i]=round;
     next|=bit;
    }
   }
   if(next===known)break;
   known=next;
  }
  return known;
 }
 for(let edges=0;edges<65536;edges++){
  for(let i=0;i<N;i++)adj[i]=(edges>>(i*N))&full;
  for(let safe=0;safe<=full;safe++){
   let allCertified=true;
   for(let i=0;i<N;i++){expected[i]=depth(i,0,safe);if(!expected[i])allCertified=false;}
   certify(safe,rank);
   for(let i=0;i<N;i++){
    if(rank[i]!==expected[i])throw Error(JSON.stringify({edges,safe,i,expected:expected[i],actual:rank[i]}));
    checks++;if(rank[i]){certified++;rankSum+=rank[i];}else rejected++;
    if(rank[i]>1)killed.flattenRanks++;
    if(rank[i]&&!allCertified)killed.globalPoison++;
   }
   for(const [mode,key] of [[1,"seedCycles"],[2,"ignoreLocal"],[3,"oneRound"]]){
    certify(safe,wrongRank,mode);
    for(let i=0;i<N;i++)if(wrongRank[i]!==expected[i])killed[key]++;
   }
   graphs++;
  }
 }
 if(graphs!==1048576||checks!==4194304||certified+rejected!==checks||Object.values(killed).some(x=>x===0))throw Error("rank census or mutation coverage");
 return {graphs,checks,certified,rejected,rankSum,killed};
}
const fourNodeRanks = checkFourNodeRanks();
// Preserve the existing single-object CI receipt and all original fields.
// Independently pin the expanded census so an incomplete traversal cannot pass.
if(fourNodeRanks.graphs!==1048576 || fourNodeRanks.checks!==4194304 ||
   fourNodeRanks.certified!==145596 || fourNodeRanks.rejected!==4048708 ||
   fourNodeRanks.rankSum!==162160 ||
   Object.keys(fourNodeRanks.killed).length!==5 ||
   Object.values(fourNodeRanks.killed).some(x=>x<=0)) throw Error("four-node receipt mismatch");
console.log(JSON.stringify({...threeNode,fourNodeRanks}));
