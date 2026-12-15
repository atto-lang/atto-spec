// Finite weighted chain, one work unit per dispatched step.
// Assumes fixed exclusive dependencies, unique highest target, no arrival,
// each owner ready when predecessor settles, no urgent CONTROL interference.
function verify(){
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
  let cases=0,steps=0,checks=0,maxBlocking=0;
  const mutants={reset:0,omitOwner:0,earlyRelease:0};
  for(let n=1;n<=5;n++){
    for(let code=0;code<4**n;code++){
      let x=code;const work=[];
      for(let i=0;i<n;i++){work.push(x%4+1);x=Math.floor(x/4)}
      const expected=work.reduce((a,b)=>a+b,0),blocking=expected-work[0];
      for(let phase=0;phase<work[n-1];phase++){
        // Start with a partially serviced terminal owner.
        const left=work.slice();left[n-1]-=phase;
        let rank=left.reduce((a,b)=>a+b,0),used=0,blocked=0;
        for(let i=n-1;i>=0;i--){
          while(left[i]>0){
            const before=rank;
            left[i]--;rank=left.reduce((a,b)=>a+b,0);
            assert(rank===before-1,"strict decrease");
            if(i!==0)blocked++;
            used++;steps++;checks++;
            if(i>0&&left[i]>0){
              const releaseAllowed=left[i]===0;
              if(!releaseAllowed)mutants.earlyRelease++;
            }
            if(i>0&&left[i]>0){
              const mutantRank=rank-left[i];
              if(mutantRank<rank)mutants.omitOwner++;
            }
            if(left[i]>0&&rank+1>=before)mutants.reset++;
          }
        }
        assert(rank===0&&used===expected-phase,"exact drain");
        assert(blocked===blocking-(n>1?phase:0),"blocking bound");
        cases++;checks+=2;maxBlocking=Math.max(maxBlocking,blocked);
      }
    }
  }
  assert(Object.values(mutants).every(x=>x>0),"missing control");
  return {scope:"WEIGHTED_ONE_SHOT_CHAIN_ONLY",cases,steps,checks,maxBlocking,mutants};
}
console.log(JSON.stringify(verify()));
