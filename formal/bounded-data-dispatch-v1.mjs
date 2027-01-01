// Candidate policy, not a production CONTROL admission rule.
// Continuously eligible DATA target, finite fixed round-robin identities,
// bounded optional CONTROL bursts, one completed dispatch per step.
// Urgent nondeferrable CONTROL, unbounded turns, idle carriers, and
// intermittent eligibility are outside the bound.
function verify(){
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
  const distance=(n,c,t)=>(t+n-c)%n;
  const rank=(n,b,c,s,t)=>(b+1)*distance(n,c,t)+b-s+1;
  function step(n,b,c,s,mask,control,mutant="none"){
    if(control&&(s<b||mutant==="strictControl"))
      return {c,s:Math.min(s+1,b),selected:-1};
    let d=0;while(!(mask&(1<<((c+d)%n))))d++;
    const selected=(c+d)%n;
    return {c:mutant==="stuckCursor"?c:(selected+1)%n,s:0,selected};
  }
  let checked=0,finished=0,rankDrops=0,maxBound=0,tight=0;
  const mutants={strictControl:0,stuckCursor:0};
  for(let n=1;n<=8;n++)for(let b=0;b<=4;b++){
    for(let t=0;t<n;t++)for(let c=0;c<n;c++)for(let s=0;s<=b;s++){
      const r=rank(n,b,c,s,t);
      assert(r>0&&r<=n*(b+1),"rank range");
      for(let mask=1;mask<1<<n;mask++){
        if(!(mask&(1<<t)))continue;
        for(const control of [false,true]){
          const a=step(n,b,c,s,mask,control);checked++;
          if(a.selected===t)finished++;
          else{
            assert(rank(n,b,a.c,a.s,t)<r,"rank not decreasing");
            rankDrops++;
          }
          for(const m of Object.keys(mutants)){
            const q=step(n,b,c,s,mask,control,m);
            if(q.selected!==t&&rank(n,b,q.c,q.s,t)>=r)mutants[m]++;
          }
        }
      }
      // All participants continuously eligible and optional CONTROL always
      // backlogged realizes the exact bound from every starting state.
      let x={c,s},count=0;
      do{
        x=step(n,b,x.c,x.s,(1<<n)-1,true);
        count++;
        assert(count<=r,"tight witness exceeded bound");
      }while(x.selected!==t);
      assert(count===r,"expected tight trace");
      tight++;
      maxBound=Math.max(maxBound,count);
    }
  }
  assert(Object.values(mutants).every(x=>x>0),"mutant survived");
  return {scope:"CONDITIONAL_BOUNDED_DATA_DISPATCH_ONLY",checked,finished,rankDrops,tight,maxBound,mutants};
}
console.log(JSON.stringify(verify()));
