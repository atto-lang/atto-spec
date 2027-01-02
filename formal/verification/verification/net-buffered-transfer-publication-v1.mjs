// HOST_ONLY bounded transfer and publication contract for the .NET host API.
// Concrete test harness is separate. This model abstracts the ordered lock pair
// as a single commit boundary, and at most two competing publication claimants.
// It does not prove CLR memory ordering, callback liveness, allocation or AOT.
function verifyTransfer(mutant="") {
  let cases=0, commits=0, misses=0;
  const req=(x,m)=>{if(!x)throw Error(m)};
  const values=[[],[1],[2],[1,2],[2,1],[1,2,3]];
  for(let ac=1;ac<=3;ac++)for(let bc=1;bc<=3;bc++)
  for(const a of values.filter(x=>x.length<=ac))for(const b of values.filter(x=>x.length<=bc))
  for(const aClosed of [false,true])for(const bClosed of [false,true]){
    const beforeA=[...a],beforeB=[...b],actualA=[...a],actualB=[...b];
    const expected=aClosed&&!a.length?"eof":bClosed?"closed":!a.length?"empty":b.length===bc?"full":"move";
    let status;
    if(mutant==="closed_first"&&bClosed)status="closed";
    else if(aClosed&&!actualA.length)status="eof";
    else if(bClosed)status="closed";
    else if(!actualA.length)status="empty";
    else if(actualB.length===bc)status="full";
    else status="move";
    if(status==="move"){
      const value=mutant==="reverse_fifo"?actualA.pop():actualA.shift();
      if(mutant!=="lost_value")actualB.push(value);
      commits++;
    }else{
      if(mutant==="consume_on_miss"&&actualA.length)actualA.shift();
      misses++;
    }
    req(status===expected,"terminal or miss precedence");
    const wantedA=expected==="move"?beforeA.slice(1):beforeA;
    const wantedB=expected==="move"?beforeB.concat(beforeA[0]):beforeB;
    req(JSON.stringify(wantedA)===JSON.stringify(actualA)&&JSON.stringify(wantedB)===JSON.stringify(actualB),"FIFO / miss refinement");
    req(actualA.length+actualB.length===beforeA.length+beforeB.length,"payload debt");
    cases++;
  }
  return {cases,commits,misses};
}
function verifyPublication(mutant=""){
  const initial={locked:true,committed:false,receipt:false,claims:[0,0],owner:-1,dispatch:[0,0],failure:false,reported:false};
  const seen=new Set([JSON.stringify(initial)]),todo=[initial];let edges=0;
  const req=(b,m)=>{if(!b)throw Error(m)};
  while(todo.length){
    const s=todo.pop();
    req(!s.receipt||s.committed,"receipt before commit");
    req(s.claims.filter(x=>x===1).length<=1,"duplicate publication claim");
    req(s.dispatch.every(n=>n<=1),"duplicate callback");
    req(!s.locked||s.dispatch.every(n=>n===0),"callback under commit lock");
    req(!s.dispatch.some(n=>n>0)||s.committed,"callback before commit");
    if(s.owner>=0&&s.dispatch.every(n=>n===1))req(!s.failure||s.reported,"callback fault lost");
    const add=f=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);todo.push(t);}};
    if(!s.committed)add(t=>{t.committed=true;if(mutant==="early_receipt")t.receipt=true;});
    if(s.locked&&s.committed)add(t=>{t.locked=false;t.receipt=true;});
    if(s.receipt||mutant==="publish_locked"&&s.committed){
      for(let i=0;i<2;i++)if(s.claims[i]===0)add(t=>{
        if(t.owner<0||mutant==="double_claim"){t.claims[i]=1;t.owner=i;}
        else t.claims[i]=2;
      });
    }
    if(s.owner>=0&&(!s.locked||mutant==="publish_locked")){
      if(!s.dispatch[0]){add(t=>{t.dispatch[0]++;});add(t=>{t.dispatch[0]++;t.failure=true;t.reported=mutant!=="lost_fault";});}
      else if(!s.dispatch[1])add(t=>{t.dispatch[1]++;});
      if(mutant==="repeat_callback"&&s.dispatch[0]===1)add(t=>{t.dispatch[0]++;});
    }
  }
  return {states:seen.size,edges};
}
function run(){
  const transfer=verifyTransfer(),publication=verifyPublication();
  const rejected=[];
  for(const m of ["closed_first","reverse_fifo","lost_value","consume_on_miss"]){try{verifyTransfer(m)}catch(e){rejected.push({mutation:m,reason:e.message});continue}throw Error("survived "+m)}
  for(const m of ["publish_locked","double_claim","repeat_callback","lost_fault"]){try{verifyPublication(m)}catch(e){rejected.push({mutation:m,reason:e.message});continue}throw Error("survived "+m)}
  return {transfer,publication,rejected};
}
console.log(JSON.stringify(run(),null,2));
