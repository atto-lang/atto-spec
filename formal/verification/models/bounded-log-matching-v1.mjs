// Bounded reference: not a Raft implementation or unbounded proof.
function verifyLogSafety(){
 const N=3, MAX_TERM=5, MAX_LOG=2;
 const initial={term:0,leader:-1,logs:[[],[],[]],committed:[]};
 const last=l=>l.length?l[l.length-1]:0;
 const fresh=(a,b)=>last(a)>last(b)||(last(a)===last(b)&&a.length>=b.length);
 const prefix=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
 const key=s=>JSON.stringify(s);
 function explore(mutant=""){
  const queue=[{s:initial,parent:-1,action:"start"}],seen=new Set([key(initial)]);
  let edges=0,elections=0,appends=0,replications=0,commits=0;
  for(let q=0;q<queue.length;q++){
   const {s}=queue[q];
   let failure="";
   if(s.leader>=0&&!prefix(s.committed,s.logs[s.leader]))failure="leader lost committed prefix";
   for(let i=0;i<N;i++)for(let j=i+1;j<N;j++)
     for(let k=0;k<Math.min(s.logs[i].length,s.logs[j].length);k++)
       if(s.logs[i][k]===s.logs[j][k]&&!prefix(s.logs[i].slice(0,k+1),s.logs[j]))failure="log matching violated";
   if(failure){const trace=[];for(let i=q;i>=0;i=queue[i].parent)trace.push(queue[i].action);return {safe:false,failure,states:seen.size,edges,witness:trace.reverse()};}
   function step(t,action){edges++;const k=key(t);if(!seen.has(k)){seen.add(k);queue.push({s:t,parent:q,action});}}
   if(s.term<MAX_TERM)for(let c=0;c<N;c++){
     const eligible=s.logs.filter(l=>mutant==="stale-election"||fresh(s.logs[c],l)).length;
     if(eligible>=2){step({...s,term:s.term+1,leader:c},`elect ${c} term ${s.term+1}`);elections++;}
   }
   if(s.leader<0)continue;
   const l=s.logs[s.leader];
   if(l.length<MAX_LOG){const logs=s.logs.slice();logs[s.leader]=[...l,s.term];step({...s,logs},`append term ${s.term} index ${l.length+1}`);appends++;}
   for(let f=0;f<N;f++)if(f!==s.leader){
     const target=s.logs[f];
     for(let k=0;k<l.length;k++){
       if(k>target.length||(k>0&&mutant!=="skip-prev-term"&&target[k-1]!==l[k-1]))continue;
       if(target[k]===l[k])continue;
       const logs=s.logs.slice();logs[f]=[...target.slice(0,k),l[k]];
       step({...s,logs},`replicate ${s.leader}->${f} index ${k+1}`);replications++;
     }
   }
   for(let k=s.committed.length;k<l.length;k++){
     if(l[k]!==s.term&&mutant!=="prior-term-commit")continue;
     if(s.logs.filter(x=>x[k]===l[k]).length>=2){
       step({...s,committed:l.slice(0,k+1)},`commit index ${k+1} term ${l[k]}`);commits++;
     }
   }
  }
  return {safe:true,states:seen.size,edges,elections,appends,replications,commits};
 }
 const correct=explore(), controls=["stale-election","skip-prev-term","prior-term-commit"].map(m=>({mutant:m,...explore(m)}));
 if(!correct.safe||controls.some(x=>x.safe))throw Error(JSON.stringify({correct,controls}));
 return {status:"PASS",correct,controls,bounds:{nodes:N,terms:MAX_TERM,entriesPerLog:MAX_LOG},scope:"abstract globally serialized elections, one leader per term, one entry identity per term/index, immediate replication, no disk/network/payload proof"};
}
console.log(JSON.stringify(verifyLogSafety()));
