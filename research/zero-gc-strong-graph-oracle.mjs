// Research-only independent bounded reference; tracks atto-spec #274.
// Run: node research/zero-gc-strong-graph-oracle.mjs
// Mathematical invariant: zero-indegree peeling leaves exactly vertices
// reachable from external roots or directed cycles. A surviving vertex has
// an incoming owner in the residual graph or a root. Following predecessors
// in a finite graph reaches a root or repeats a vertex. Conversely, a cycle
// or root and its descendants cannot be peeled while their predecessor survives.
// This is an argument for finite frozen graphs, not proof of actual runtime
// reference counting, weak upgrade, concurrency or compiler admission.
function strongGraphOracle() {
  // Bounded reference model only. Nodes are immutable during release;
  // each edge is a strong owner, with at most one edge per ordered pair.
  // Root bits are remaining external owners. Weak edges are not counted.
  // No concurrency, callbacks, resurrection, allocator or compiler refinement.
  const n=4, limit=1<<n, graphs=1<<(n*n);
  let cases=0, noRootReclaimed=0, noRootRetained=0;
  function residual(rows,roots) {
    const count=Array(n).fill(0);
    for(let j=0;j<n;j++) {
      count[j]=(roots>>j)&1;
      for(let i=0;i<n;i++) count[j]+=(rows[i]>>j)&1;
    }
    let live=limit-1;
    while(true) {
      let i=0;
      while(i<n && (!(live&(1<<i)) || count[i]!==0)) i++;
      if(i===n) return live;
      live &= ~(1<<i);
      for(let j=0;j<n;j++) if(rows[i]&(1<<j)) count[j]--;
    }
  }
  function check(ok,msg) {if(!ok)throw Error(msg);}
  for(let g=0;g<graphs;g++) {
    const rows=Array.from({length:n},(_,i)=>(g>>(i*n))&(limit-1));
    // Independent oracle: positive-length reachability by transitive closure.
    const reach=rows.slice();
    for(let k=0;k<n;k++) for(let i=0;i<n;i++) if(reach[i]&(1<<k)) reach[i]|=reach[k];
    let cycleReach=0;
    for(let i=0;i<n;i++) if(reach[i]&(1<<i)) cycleReach|=reach[i];
    for(let roots=0;roots<limit;roots++) {
      let want=roots|cycleReach;
      for(let i=0;i<n;i++) if(roots&(1<<i)) want|=reach[i];
      const got=residual(rows,roots);
      check(got===want,`mismatch g=${g}, roots=${roots}, got=${got}, want=${want}`);
      cases++;
      if(!roots) {if(got===0)noRootReclaimed++;else noRootRetained++;}
    }
  }
  // Mutation control: treating a weak back edge as strong leaks a two-node cycle.
  check(residual([2,0,0,0],0)===0,"weak back-edge graph should reclaim");
  check(residual([2,1,0,0],0)===3,"weak-as-strong mutation not detected");
  // Mutation control: ignoring a live external root incorrectly frees reachable data.
  check(residual([2,0,0,0],1)===3 && residual([2,0,0,0],0)===0,"root-drop mutation not detected");
  // Mutation control: excluding self-loops from admission permits a leak.
  check(residual([1,0,0,0],0)===1,"self-loop mutation not detected");
  return {graphs,cases,noRootReclaimed,noRootRetained,mutationControls:3};
}
console.log(JSON.stringify(strongGraphOracle()));
