// Bounded abstract optimistic-commit history reference, not production implementation evidence.
function verifyQueueHistories() {
  const max = 3;
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const copy = x => JSON.parse(JSON.stringify(x));
  const state = (e,d,w,s=false) => ({e,d,w,s});
  // Sequential reference; token identity and clock inputs are trusted, not minted here.
  function spec(x,o,mutant='none') {
    const valid = !x.s && o.n >= x.w;
    let out = null;
    if (o.k==='claim' && valid && o.n>=x.d && o.ttl>0 && x.e<max && o.ttl<=max-o.n)
      out = state(x.e+1,o.n+o.ttl,o.n);
    if (o.k!=='claim' && valid && (mutant==='identity-blind'||o.id===o.tid) &&
        o.t>0 && o.t===x.e && (mutant==='inclusive-expiry'?o.n<=x.d:o.n<x.d)) {
      if (o.k==='complete') out=state(x.e,x.d,o.n,true);
      if (o.k==='renew' && o.p>x.d) out=state(x.e,o.p,o.n);
    }
    return {ok:out!==null,slot:out??x};
  }
  function oracle(initial,ops,workers,actual) {
    for(const order of [[0,1],[1,0]]) {
      const [i,j]=order;
      if(workers[j].end<workers[i].start) continue;
      const slots=copy(initial); const results=[];
      for(const k of order) {
        const o=ops[k],r=spec(slots[o.id],o);slots[o.id]=r.slot;results[k]=r.ok;
      }
      if(same(slots,actual)&&workers.every((w,i)=>w.ok===results[i])) return true;
    }
    return false;
  }
  const scenarios=[
    [state(0,0,0),state(0,0,0)],
    [state(1,2,0),state(1,2,0)],
    [state(1,1,1),state(2,3,1)],
    [state(3,3,2),state(1,2,1,true)]
  ];
  const ops=[];
  for(const id of [0,1]) {
    const base={id,tid:id,n:1,ttl:1,t:1,p:3};
    ops.push({...base,k:'claim',n:0}, {...base,k:'claim',n:2},
      {...base,k:'claim',n:3,ttl:1}, {...base,k:'complete'},
      {...base,k:'complete',n:2}, {...base,k:'complete',tid:1-id},
      {...base,k:'renew'}, {...base,k:'renew',p:2});
  }
  function run(mutant,stopOnFailure=false) {
    let histories=0,retries=0,failures=0,witness=null;
    function dfs(initial,operations,slots,versions,workers,time,trace) {
      if(workers.every(w=>w.pc===3)) {
        histories++;
        if(!oracle(initial,operations,workers,slots)) {
          failures++;
          witness??={initial,operations,workers,slots,trace};
        }
        return;
      }
      for(let i=0;i<2;i++) {
        if(stopOnFailure&&failures)return;
        const w=workers[i],o=operations[i];
        if(w.pc===3)continue;
        const next=copy(workers),ns=copy(slots),nv=[...versions],u=next[i];
        let action='';
        if(w.pc===0) {u.pc=1;u.start=time;action='invoke';}
        else if(w.pc===1) {u.pc=2;u.snap=copy(slots[o.id]);u.version=versions[o.id];action='read';}
        else if(w.version!==versions[o.id]&&mutant!=='stale-publish') {u.pc=1;retries++;action='retry';}
        else {
          const r=spec(w.snap,o,mutant);
          if(r.ok) {ns[o.id]=r.slot;nv[o.id]++;}
          u.ok=r.ok;u.pc=3;u.end=time;action='respond:'+r.ok;
        }
        dfs(initial,operations,ns,nv,next,time+1,[...trace,i+':'+action]);
      }
    }
    for(const initial of scenarios)for(const a of ops)for(const b of ops) {
      dfs(initial,[a,b],copy(initial),[0,0],[{pc:0},{pc:0}],0,[]);
      if(stopOnFailure&&failures)return {histories,retries,failures,witness};
    }
    return {histories,retries,failures,witness};
  }
  const baseline=run('none');
  if(baseline.failures||baseline.histories===0||baseline.retries===0)throw Error('baseline failed '+JSON.stringify(baseline));
  const mutants={};
  for(const name of ['stale-publish','identity-blind','inclusive-expiry']) {
    const r=run(name,true);if(!r.failures)throw Error('mutant survived '+name);mutants[name]=r;
  }
  return {scenarios:scenarios.length*ops.length*ops.length,baseline,mutants};
}
const result=verifyQueueHistories();
console.log(JSON.stringify(result));
