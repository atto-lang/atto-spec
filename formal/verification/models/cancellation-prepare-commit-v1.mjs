// Independent finite-state reference, not production code or a memory-order proof.
function runModel(){
  // Two-phase optimistic admission and dispatch: single link, two competing
  // dispatchers. Linearization is at commit, not prepare. No real threads.
  const start={phase:0,ret:0,cancelled:false,admit:0,snap:false,pending:0,done:0,queued:0,delivered:0};
  const acts=['prepare-admit','commit-admit','cancel','retire-source','retire-target','close','prepare-dispatch-0','prepare-dispatch-1','commit-dispatch-0','commit-dispatch-1'];
  function step(s,a,m){
    const n={...s};
    const queue=()=>{n.phase=3;n.queued++};
    if(a==='prepare-admit'&&s.admit===0&&s.phase===0&&!s.ret){n.admit=1;n.snap=s.cancelled}
    if(a==='commit-admit'&&s.admit===1){
      n.admit=2;n.snap=false;
      if(s.phase===0&&(!s.ret||m==='stale-admission')){
        if(m==='stale-cancel-snapshot'?s.snap:s.cancelled)queue();else n.phase=1;
      }
    }
    if(a==='cancel'&&!(s.ret&1)){n.cancelled=true;if(s.phase===1)queue()}
    if(a==='retire-source'||a==='retire-target'){
      n.ret|=a==='retire-source'?1:2;
      if(s.phase===1)n.phase=2;
      if(s.phase===3&&m==='drop-on-retire')n.phase=2;
    }
    if(a==='close'&&s.phase===1)n.phase=2;
    for(let i=0;i<2;i++){
      const b=1<<i;
      if(a==='prepare-dispatch-'+i&&s.phase===3&&!(s.pending&b)&&!(s.done&b))n.pending|=b;
      if(a==='commit-dispatch-'+i&&(s.pending&b)){
        n.pending&=~b;n.done|=b;
        if(s.phase===3||m==='stale-dispatch'){n.phase=4;n.delivered++}
      }
    }
    return n;
  }
  function projection(s){return [s.phase,s.ret,s.cancelled,s.queued,s.delivered]}
  // Independent sequential oracle: operations that merely prepare stutter.
  function oracle(s,a){
    let [phase,ret,cancelled,queued,delivered]=projection(s);
    switch(a){
      case 'commit-admit':
        if(s.admit===1&&phase===0&&ret===0){
          if(cancelled){phase=3;queued++}else phase=1;
        }break;
      case 'cancel':
        if(!(ret&1)){cancelled=true;if(phase===1){phase=3;queued++}}break;
      case 'retire-source':case 'retire-target':
        ret|=a==='retire-source'?1:2;if(phase===1)phase=2;break;
      case 'close':if(phase===1)phase=2;break;
      case 'commit-dispatch-0':case 'commit-dispatch-1':
        if((s.pending&(1<<Number(a.at(-1))))&&phase===3){phase=4;delivered++}break;
    }
    return [phase,ret,cancelled,queued,delivered];
  }
  function bad(s,a,n){
    if(n.phase===1&&n.ret)return 'admit-after-retirement';
    if(n.phase===1&&n.cancelled)return 'lost-cancellation';
    if(n.queued!==Number(n.phase===3||n.phase===4))return 'notification-conservation';
    if(n.delivered!==Number(n.phase===4)||n.delivered>n.queued)return 'duplicate-dispatch';
    if(JSON.stringify(projection(n))!==JSON.stringify(oracle(s,a)))return 'sequential-refinement';
    return null;
  }
  function explore(m){
    const key=s=>JSON.stringify(s),seen=new Set([key(start)]),q=[{s:start,trace:[]}];
    let transitions=0,retireBetween=false,cancelBetween=false,contenders=false,staleCommit=false;
    for(let j=0;j<q.length;j++){
      const {s,trace}=q[j];
      for(const a of acts){
        const n=step(s,a,m);transitions++;
        if(a==='commit-admit'&&s.admit===1&&s.ret&&n.phase===0)retireBetween=true;
        if(a==='commit-admit'&&s.admit===1&&!s.snap&&s.cancelled&&n.phase===3)cancelBetween=true;
        if(n.pending===3)contenders=true;
        if(a.startsWith('commit-dispatch')&&s.phase===4&&s.pending!==n.pending&&n.delivered===1)staleCommit=true;
        const why=bad(s,a,n);if(why)return {states:seen.size,transitions,why,witness:[...trace,a]};
        const k=key(n);if(!seen.has(k)){seen.add(k);q.push({s:n,trace:[...trace,a]})}
      }
    }
    if(!(retireBetween&&cancelBetween&&contenders&&staleCommit))throw Error('vacuous interleaving coverage');
    return {states:seen.size,transitions,retireBetween,cancelBetween,contenders,staleCommit};
  }
  const baseline=explore('none');if(baseline.why)throw Error(JSON.stringify(baseline));
  const expected={'stale-admission':'admit-after-retirement','stale-cancel-snapshot':'lost-cancellation','drop-on-retire':'notification-conservation','stale-dispatch':'duplicate-dispatch'};
  const mutants={};for(const [m,why] of Object.entries(expected)){const r=explore(m);if(r.why!==why)throw Error(m+': '+JSON.stringify(r));mutants[m]=r}
  return {scope:'BOUNDED_MODEL_ONLY',baseline,mutants};
}
console.log(JSON.stringify(runModel()));
