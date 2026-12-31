// HOST_ONLY bounded abstract refinement of NativeRequiredOperationScope.
// Two slots, four generations, all stale receipts retained. Ghost ledger
// checks admission, settlement, retirement, cancellation and fault accounting.
// Does not prove the C++ memory model, allocation failures or guest integration.
function explore(mutant="") {
  // Two physical slots, at most four immutable generation receipts; retain
  // all receipts so stale operations are exercised after slot reuse.
  const initial={slots:[0,0],phase:[0,0],history:[],ledger:[],faults:0,expectedFaults:0,pending:0,sealed:false,cancelled:false};
  const todo=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0,staleAttempts=0;
  const require=(b,m)=>{if(!b)throw Error(m)};
  while(todo.length){
    const s=todo.pop();
    require(s.pending===s.phase.filter(x=>x!==0).length,"physical debt mismatch");
    require(s.pending===s.ledger.filter(x=>x===1||x===2).length,"independent ledger debt mismatch");
    require(s.faults===s.expectedFaults,"fault accounting mismatch");
    for(let i=0;i<2;i++){
      if(s.phase[i]===0)continue;
      const g=s.slots[i];require(g>0&&s.history[g-1]===i&&s.ledger[g-1]===s.phase[i],"generation/phase refinement mismatch");
    }
    const add=f=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
    if(!s.sealed)add(t=>{t.sealed=true;});
    if(!s.cancelled&&(!s.sealed||s.pending!==0))add(t=>{t.sealed=true;t.cancelled=true;});
    const drain=s.sealed&&(s.pending===0||mutant==="early_drain");
    require(!drain||s.ledger.every(x=>x===3),"premature drain");
    const free=s.phase.indexOf(0);
    if(free!==-1&&s.history.length<4){
      for(let parent=0;parent<=s.history.length;parent++){
        const expected=parent===0?!s.sealed:(!s.cancelled&&s.ledger[parent-1]===1);
        const valid=parent===0?!s.sealed:((!s.cancelled||mutant==="cancel_admission")&&s.slots[s.history[parent-1]]===parent&&s.phase[s.history[parent-1]]===1);
        require(valid===expected,"invalid child admission");
        if(valid)add(t=>{t.history.push(free);t.ledger.push(1);t.slots[free]=t.history.length;t.phase[free]=1;t.pending++;});
      }
    }
    for(let g=1;g<=s.history.length;g++){
      const i=s.history[g-1],same=s.slots[i]===g;
      for(const op of ["ok","fault","retire"]){
        const expected=op==="retire"?s.ledger[g-1]===2:s.ledger[g-1]===1;
        const valid=(same||mutant==="stale")&&(op==="retire"?(s.phase[i]===2||(mutant==="early_retire"&&s.phase[i]===1)):s.phase[i]===1);
        if(!same&&s.phase[i]!==0)staleAttempts++;
        require(valid===expected,"stale or wrong-phase receipt accepted");
        if(valid)add(t=>{
          if(op==="retire"){t.phase[i]=0;t.ledger[g-1]=3;t.pending--;}
          else {t.phase[i]=2;t.ledger[g-1]=2;if(op==="fault"){t.expectedFaults++;if(mutant!=="lost_fault")t.faults++;}}
        });
      }
    }
  }
  return {states:seen.size,edges,staleAttempts};
}
function run(){const baseline=explore();const mutants=["early_drain","cancel_admission","stale","early_retire","lost_fault"].map(m=>{try{explore(m)}catch(e){return {mutation:m,reason:e.message}}throw Error("mutation survived "+m)});return {baseline,mutants};}
console.log(JSON.stringify(run(),null,2));
