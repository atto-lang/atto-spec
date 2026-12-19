// Bounded one-shot exclusive resource wait model. Each participant waits
// on at most one current owner. Higher numbers mean higher priority.
// No dynamic admissions, I/O or urgent CONTROL. Not production policy.
function verify(){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const n=4;
  function chain(wait,i){
    const seen=new Set();
    while(i!==-1){
      if(seen.has(i))return null;
      seen.add(i);i=wait[i];
    }
    return seen;
  }
  function donation(wait,base,mutant="none"){
    const p=base.slice();
    for(let round=0;round<n;round++){
      let change=false;
      for(let i=0;i<n;i++){
        const j=wait[i];
        if(j===-1)continue;
        const v=mutant==="directOnly"?base[i]:p[i];
        if(v>p[j]){p[j]=v;change=true;}
      }
      if(!change||mutant==="directOnly")return p;
    }
    return p;
  }
  let graphs=0,cycles=0,assignments=0,checks=0,drains=0,maxBlocking=0,revocations=0;
  const mutants={directOnly:0,basePriority:0,retainDonation:0};
  for(let enc=0;enc<Math.pow(n+1,n);enc++){
    let e=enc;const wait=[];
    for(let i=0;i<n;i++){wait.push(e%(n+1)-1);e=Math.floor(e/(n+1));}
    const chains=wait.map((_,i)=>chain(wait,i));
    if(chains.some(x=>x===null)){cycles++;continue;}
    graphs++;
    for(let code=0;code<Math.pow(3,n);code++){
      let x=code;const base=[];
      for(let i=0;i<n;i++){base.push(x%3);x=Math.floor(x/3);}
      const actual=donation(wait,base);
      const expected=base.map((v,j)=>Math.max(v,...base.filter((_,i)=>chains[i].has(j))));
      check(actual.every((v,j)=>v===expected[j]),"least donation fixed point");
      for(let j=0;j<n;j++)check(actual[j]>=base[j],"base priority reduced");
      checks+=n+1;assignments++;
      if(donation(wait,base,"directOnly").some((v,j)=>v!==expected[j]))mutants.directOnly++;
      // Remove one wait edge without retiring either endpoint. Recompute
      // instead of retaining the previously donated priority.
      for(let i=0;i<n;i++)if(wait[i]!==-1){
        const changed=wait.slice();changed[i]=-1;
        const after=donation(changed,base);
        const oracle=base.map((v,j)=>Math.max(v,...base.filter((_,k)=>chain(changed,k).has(j))));
        check(after.every((v,j)=>v===oracle[j]&&v<=actual[j]),"revocation");
        revocations++;checks++;
        if(after.some((v,j)=>v!==actual[j]))mutants.retainDonation++;
      }
      // Unique highest base priority; one-shot owners finish on dispatch.
      const high=Math.max(...base);
      if(base.filter(x=>x===high).length!==1)continue;
      const target=base.indexOf(high),initialDepth=chains[target].size;
      let w=wait.slice(),retired=new Set(),count=0;
      while(!retired.has(target)){
        const p=donation(w,base.map((v,i)=>retired.has(i)?-1:v));
        const ready=Array.from({length:n},(_,i)=>i).filter(i=>!retired.has(i)&&w[i]===-1);
        const best=Math.max(...ready.map(i=>p[i]));
        const choices=ready.filter(i=>p[i]===best);
        check(choices.length===1,"unique donated owner must be sole highest ready");
        const selected=choices[0];
        check(chain(w,target).has(selected),"unrelated task ran");
        const baseBest=Math.max(...ready.map(i=>base[i]));
        if(ready.some(i=>base[i]===baseBest&&i!==selected))mutants.basePriority++;
        retired.add(selected);w[selected]=-1;
        for(let j=0;j<n;j++)if(w[j]===selected)w[j]=-1;
        count++;
        check(count<=initialDepth,"blocking bound exceeded");
        if(!retired.has(target))check(chain(w,target).size===initialDepth-count,"chain rank");
        checks+=3;
      }
      check(count===initialDepth,"tight one-shot chain bound");
      maxBlocking=Math.max(maxBlocking,count-1);drains++;
    }
  }
  check(Object.values(mutants).every(x=>x>0),"missing negative control");
  return {scope:"FINITE_ONE_SHOT_PRIORITY_DONATION_ONLY",graphs,cycles,assignments,checks,drains,revocations,maxBlocking,mutants};
}
console.log(JSON.stringify(verify()));
