// Two leaf actors with independent generations and a shared supervisor budget.
// Abstract interleavings only; no scheduler, allocator or memory ordering claim.
function verify(){
  const assert=(ok,m)=>{if(!ok)throw Error(m)};
  function explore(parent,limits,mutant=""){
    const initial={sealed:false,total:0,actors:limits.map(()=>({phase:0,g:1,seq:0,used:0,held:0,ready:0,active:0}))};
    const key=JSON.stringify,states=[initial],seen=new Set([key(initial)]),kinds=new Set();let transitions=0,denials=0;
    const coverage={parentFullLocalFree:0,sealAcceptedPublication:0,stopActiveRetention:0,staleRestartToken:0,finishWhileStopped:0,foreignOwnerDenial:0};
    for(let cursor=0;cursor<states.length;cursor++){
      const s=states[cursor];
      function emit(kind,i,change,meta={}){
        const t={...s,actors:s.actors.map(a=>({...a}))};change(t,t.actors[i]);
        if(meta.deny)assert(key(t)===key(s),"denial stutter");
        let sum=0;
        for(let j=0;j<t.actors.length;j++){
          const a=t.actors[j];sum+=a.used;
          assert(a.used===Number(a.held!==0)+Number(a.ready!==0)+Number(a.active!==0),"leaf credit conservation");
          assert(a.used>=0&&a.used<=limits[j],"leaf cap");
          assert(a.seq>=0&&a.seq<=2&&a.g>=1&&a.g<=2,"bounded identity");
          const ids=[a.held,a.ready,a.active].filter(Boolean);
          assert(new Set(ids).size===ids.length&&ids.every(x=>x<=a.seq),"unique local ticket");
          assert(a.phase!==2||a.used===0,"retired actor owns no credits");
          assert(a.phase===0||(!a.held&&!a.ready),"stopped ingress fence");
          if(j!==i&&kind!=="seal")assert(key(a)===key(s.actors[j]),"sibling isolation");
        }
        assert(sum===t.total,"supervisor conservation");
        assert(t.total>=0&&t.total<=parent,"supervisor cap");
        const before=s.actors[i],after=t.actors[i];
        if(kind==="reserve")assert(!s.sealed&&before.phase===0&&after.seq===before.seq+1,"admission fence");
        if(kind==="publish"||kind==="cancel")assert(meta.owner===i&&meta.g===before.g&&meta.ticket===before.held&&before.held!==0,"reservation identity");
        if(kind==="dispatch")assert(before.active===0&&before.ready!==0&&after.active===before.ready&&after.used===before.used&&t.total===s.total,"active credit retained");
        if(kind==="finish")assert(meta.owner===i&&before.active===meta.ticket&&before.g===meta.g&&before.active!==0,"active identity");
        if(kind==="stop")assert(after.active===before.active,"stop preserves active");
        if(kind==="restart")assert(!s.sealed&&before.phase===2&&after.g===before.g+1,"restart fence");
        if(meta.witness)coverage[meta.witness]++;
        if(kind==="publish"&&s.sealed)coverage.sealAcceptedPublication++;
        if(kind==="stop"&&before.active)coverage.stopActiveRetention++;
        if(kind==="finish"&&before.phase===1)coverage.finishWhileStopped++;
        transitions++;kinds.add(kind);if(meta.deny)denials++;
        const k=key(t);if(!seen.has(k)){seen.add(k);states.push(t);assert(states.length<250000,"exploration budget")}
      }
      for(let i=0;i<limits.length;i++){
        const a=s.actors[i];
        const deny=(witness)=>emit("denied",i,()=>{},{deny:true,witness});
        if(!s.sealed&&a.phase===0&&!a.held&&a.seq<2&&a.used<limits[i]&&(s.total<parent||mutant==="ignoreParent"))
          emit("reserve",i,(t,b)=>{b.seq++;b.held=b.seq;b.used++;t.total++});
        else deny(!s.sealed&&a.phase===0&&!a.held&&a.seq<2&&a.used<limits[i]&&s.total===parent?"parentFullLocalFree":undefined);
        for(const owner of [0,1])for(const g of [1,2])for(const ticket of [1,2]){
          const meta={owner,g,ticket};
          if(a.phase===0&&a.held&&a.held===ticket&&(a.g===g||mutant==="staleGeneration")&&(owner===i||mutant==="foreignOwner")){
            if(!a.ready)emit("publish",i,(t,b)=>{b.ready=b.held;b.held=0},meta);
            else deny();
            emit("cancel",i,(t,b)=>{b.held=0;b.used--;if(mutant!=="omitParentRefund")t.total--},meta);
          }else deny(owner!==i&&a.held===ticket&&a.g===g?"foreignOwnerDenial":owner===i&&a.g===2&&g===1&&a.held===ticket?"staleRestartToken":undefined);
          if(a.active&&a.active===ticket&&a.g===g&&owner===i)emit("finish",i,(t,b)=>{b.active=0;b.used--;t.total--},meta);
          else deny();
        }
        if(a.phase===0&&a.ready&&!a.active)emit("dispatch",i,(t,b)=>{b.active=b.ready;b.ready=0;if(mutant==="earlyRelease"){b.used--;t.total--}});
        if(a.phase===0)emit("stop",i,(t,b)=>{
          const release=Number(!!b.held)+Number(!!b.ready);
          b.held=0;b.ready=0;b.used-=release;t.total-=release;b.phase=1;
          if(mutant==="dropActive"&&b.active){b.active=0;b.used--;t.total--}
        });
        if(a.phase===1&&!a.active)emit("retire",i,(t,b)=>{b.phase=2});
        if(a.phase===2&&a.g<2&&(!s.sealed||mutant==="restartSealed"))emit("restart",i,(t,b)=>{b.phase=0;b.g++;b.seq=0});
      }
      if(!s.sealed)emit("seal",0,t=>{t.sealed=true});
    }
    for(const [name,count] of Object.entries(coverage))assert(count>0,"uncovered scenario: "+name);
    return {parent,limits,states:states.length,transitions,denials,coverage,kinds:[...kinds].sort()};
  }
  const profiles=[[1,[1,1]],[2,[1,2]],[3,[2,2]]].map(([p,l])=>explore(p,l));
  const controls={};
  for(const m of ["ignoreParent","staleGeneration","foreignOwner","omitParentRefund","earlyRelease","dropActive","restartSealed"]){
    let caught;try{explore(1,[1,1],m)}catch(e){caught=e.message}
    assert(caught&&caught!=="exploration budget"&&!caught.startsWith("uncovered scenario"),"mutant survived: "+m);controls[m]=caught;
  }
  return {scope:"HIERARCHICAL_ACTIVE_CREDIT_REFERENCE_ONLY",profiles,states:profiles.reduce((s,p)=>s+p.states,0),transitions:profiles.reduce((s,p)=>s+p.transitions,0),denials:profiles.reduce((s,p)=>s+p.denials,0),controls};
}
console.log(JSON.stringify(verify(), null, 2));
