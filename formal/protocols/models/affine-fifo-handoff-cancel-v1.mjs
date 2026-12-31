// Independent bounded ownership handoff oracle, companion to reference-v1.mjs.
// Node: node models/affine-fifo-handoff-cancel-v1.mjs
// Atomic abstract transitions; not a production runtime or unbounded theorem.
function verifyOwnershipHandoff(){
 const assert=(p,m)=>{if(!p)throw Error(m)};
 const initial=()=>({sender:3,queue:[],receiver:0,disposed:0,cancelled:0});
 const key=s=>JSON.stringify(s);
 function transition(s,e,cap,mutant){
  const n={...s,queue:[...s.queue]}, b=1<<e.i;
  if(e.kind==="send"){
   if(!(s.sender&b)||(s.cancelled&b))return n;
   if(s.queue.length>=cap){if(mutant==="consume_on_full")n.sender&=~b;return n;}
   n.queue.push(e.i);if(mutant!=="retain_sender")n.sender&=~b;
  }else if(e.kind==="receive"){
   if(s.queue[0]!==e.i)return n;
   n.queue.shift();n.receiver|=b;
  }else if(e.kind==="cancel"){
   n.cancelled|=b;
   if(mutant==="reclaim_committed"&&!(s.sender&b)&&!(s.disposed&b))n.sender|=b;
  }else if(e.kind==="drop"){
   if(!(s.receiver&b))return n;
   n.receiver&=~b;n.disposed|=b;
   if(mutant==="resurrect_drop")n.sender|=b;
  }else if(e.kind==="abandon"){
   if((s.sender&b)&&(s.cancelled&b)){n.sender&=~b;n.disposed|=b;}
  }
  return n;
 }
 function check(s,n,e,cap){
  if(n.queue.length>cap||new Set(n.queue).size!==n.queue.length)return "bounded unique queue";
  for(let i=0;i<2;i++){
   const b=1<<i, locations=[!!(n.sender&b),n.queue.includes(i),!!(n.receiver&b),!!(n.disposed&b)];
   if(locations.filter(Boolean).length!==1)return "exclusive ownership and conservation";
  }
  if((s.disposed&n.disposed)!==s.disposed)return "terminal disposal";
  if((s.cancelled&n.cancelled)!==s.cancelled)return "sticky cancellation";
  if(e.kind==="cancel"&&(s.sender!==n.sender||s.receiver!==n.receiver||s.disposed!==n.disposed||JSON.stringify(s.queue)!==JSON.stringify(n.queue)))return "cancel cannot reclaim committed send";
  if(e.kind==="send"&&s.queue.length===cap&&key(s)!==key(n))return "full queue failure atomicity";
  return null;
 }
 const events=["send","receive","cancel","drop","abandon"].flatMap(kind=>[0,1].map(i=>({kind,i})));
 function explore(cap,mutant){
  const start=initial(), seen=new Map([[key(start),[]]]), work=[start];let edges=0;
  for(let k=0;k<work.length;k++)for(const e of events){
   const s=work[k],n=transition(s,e,cap,mutant),trace=[...seen.get(key(s)),e];edges++;
   const violation=check(s,n,e,cap);if(violation)return {states:seen.size,edges,violation,trace};
   if(!seen.has(key(n))){if(seen.size>=10000)throw Error("unknown: state budget exhausted");seen.set(key(n),trace);work.push(n);}
  }
  return {states:seen.size,edges,violation:null};
 }
 const cases=[1,2].map(cap=>({cap,...explore(cap,null)}));
 for(const c of cases)assert(!c.violation,"reference invariant failure");
 const controls=["consume_on_full","retain_sender","reclaim_committed","resurrect_drop"].map(mutant=>({mutant,...explore(1,mutant)}));
 for(const c of controls)assert(c.violation,"undetected mutant "+c.mutant);
 return {scope:"finite host model; two payloads, FIFO capacity 1-2, atomic operations; no runtime refinement or liveness",cases,controls};
}
console.log(JSON.stringify(verifyOwnershipHandoff(),null,2));

// Par-inspired FileSession: terminal uniqueness and correlated committed replies.
function verifySessionCompletion(){
 const assert=(p,m)=>{if(!p)throw Error(m)};
 const key=s=>JSON.stringify(s);
 // Single session, two unary transitions (open then close), one restart.
 // generation and ticket identify the precise pending call.
 const initial=()=>({g:0,step:0,phase:"ready",owner:1,pending:0,minted:0,terminal:0,uncertain:false});
 const actions=[{kind:"prepare"},{kind:"admit"},{kind:"commit"},{kind:"cancel"},{kind:"restart"},{kind:"complete"},{kind:"other_select"}];
 for(let g=0;g<=1;g++)for(let step=0;step<2;step++)actions.push({kind:"reply",g,step});
 function transition(s,a,mutant){
  const n={...s};
  const live=!s.terminal;
  switch(a.kind){
   case "prepare":if(live&&s.phase==="ready"&&s.step<2){n.phase="prepared";n.owner=0;n.pending=1;}break;
   case "admit":if(live&&s.phase==="prepared"){n.phase="admitted";if(mutant==="mint_on_admission"){n.owner=1;n.minted++;}}break;
   case "commit":if(live&&s.phase==="admitted")n.phase="committed";break;
   case "reply":
    if(live&&s.phase==="committed"&&(mutant==="wrong_ticket"||a.g===s.g&&a.step===s.step)){
     n.pending=0;n.owner=1;n.minted++;n.step++;n.phase="ready";
    }else if(mutant==="duplicate_reply"&&s.phase==="ready"&&s.step>0&&a.g===s.g&&a.step===s.step-1){n.minted++;}
    break;
   case "complete":if(live&&s.phase==="ready"&&(s.step===2||mutant==="early_complete")){n.owner=0;n.terminal=1;n.phase="completed";}break;
   case "cancel":if(live){n.uncertain=s.phase==="admitted"||s.phase==="committed";n.owner=0;n.pending=0;n.terminal=1;n.phase="aborted";if(mutant==="restore_on_cancel")n.owner=1;}break;
   case "restart":if(s.g===0){n.g=1;if(live){n.uncertain=s.phase==="admitted"||s.phase==="committed";n.owner=0;n.pending=0;n.terminal=1;n.phase="aborted";}}break;
   case "other_select":if(mutant==="consume_loser"&&live&&s.phase==="ready")n.owner=0;break;
  }
  return n;
 }
 function invariant(s,n,a){
  if(n.owner+n.pending+n.terminal!==1)return "linear authority conservation";
  if(n.minted!==n.step||n.step<0||n.step>2)return "successor accounting";
  if(n.phase==="ready"&&n.owner!==1)return "ready must own authority";
  if(["prepared","admitted","committed"].includes(n.phase)&&n.pending!==1)return "pending obligation";
  if(n.phase==="completed"&&n.step!==2)return "terminal completion requires close";
  if(s.terminal&&(n.terminal!==1||n.phase!==s.phase||n.step!==s.step||n.minted!==s.minted||n.uncertain!==s.uncertain))return "terminal absorption";
  if(n.minted!==s.minted&&!(a.kind==="reply"&&s.phase==="committed"&&a.g===s.g&&a.step===s.step))return "mint only correlated committed reply";
  if(a.kind==="other_select"&&key(s)!==key(n))return "unselected endpoint unchanged";
  if(a.kind==="cancel"&&!s.terminal&&["admitted","committed"].includes(s.phase)&&!n.uncertain)return "remote outcome uncertain";
  return null;
 }
 function explore(mutant){
  const s=initial(),seen=new Map([[key(s),[]]]),queue=[s];let edges=0;
  const coverage=new Set();
  for(let i=0;i<queue.length;i++)for(const a of actions){
   const from=queue[i],to=transition(from,a,mutant),trace=[...seen.get(key(from)),a];edges++;
   const violation=invariant(from,to,a);if(violation)return {states:seen.size,edges,violation,trace};
   if(to.phase==="completed")coverage.add("completion");
   if(to.phase==="aborted"&&to.uncertain)coverage.add("uncertain");
   if(to.g===1&&to.phase==="aborted")coverage.add("restart");
   if(a.kind==="reply"&&from.phase==="committed"&&(a.g!==from.g||a.step!==from.step)&&key(from)===key(to))coverage.add("wrong_ticket_ignored");
   if(!seen.has(key(to))){if(seen.size>=10000)throw Error("state budget exhausted");seen.set(key(to),trace);queue.push(to);}
  }
  return {states:seen.size,edges,violation:null,coverage:[...coverage].sort()};
 }
 const reference=explore(null);assert(!reference.violation,"reference invariant failed");assert(reference.coverage.length===4,"vacuous coverage");
 const controls=["mint_on_admission","wrong_ticket","duplicate_reply","early_complete","restore_on_cancel","consume_loser"].map(mutant=>({mutant,...explore(mutant)}));
 for(const c of controls)assert(c.violation,"undetected mutant "+c.mutant);
 return {scope:"finite atomic host model; two unary steps; one restart; no guest, network or unbounded liveness proof",reference,controls};
}
console.log(JSON.stringify(verifySessionCompletion(),null,2));

// Explicit fresh session after restart; actor commit and client authority are separate.
function verifyIncarnationRefinement(){
 // Finite actor/session oracle: two incarnations; explicitly fresh session;
 // Open, up to two Reads, Close. Ticket ordinal reused across incarnations.
 const assert=(p,m)=>{if(!p)throw Error(m)}, key=s=>JSON.stringify(s);
 const start={g:0,phase:"idle",client:"none",actor:"none",ticket:0,msg:"none",reads:0,uncertain:false,retired:0};
 const next={OpenFile:"Opened",ReadFile:"Opened",CloseFile:"Closed"};
 const reply={OpenFile:"OpenResult",ReadFile:"ReadResult",CloseFile:"CloseResult"};
 const legal=(s,m)=>(s.client==="Unopened"&&m==="OpenFile")||(s.client==="Opened"&&(m==="CloseFile"||m==="ReadFile"&&s.reads<2));
 const actions=[{k:"create"},{k:"restart"},{k:"admit"},{k:"commit"},{k:"cancel"},{k:"complete"}];
 for(const m of Object.keys(next))actions.push({k:"begin",m});
 for(let g=0;g<2;g++)for(let t=1;t<=4;t++)for(const r of Object.values(reply))actions.push({k:"reply",g,t,r});
 function step(s,a,mutant){
  const n={...s};
  switch(a.k){
   case "create":if(s.phase==="idle"){n.phase="owned";n.client=n.actor="Unopened";}break;
   case "restart":if(s.g===0){n.g=1;n.retired=s.phase==="idle"?0:1;n.phase=mutant==="implicit_restart_authority"?"owned":"idle";n.client=n.actor=mutant==="implicit_restart_authority"?"Unopened":"none";n.ticket=0;n.msg="none";n.reads=0;n.uncertain=false;}break;
   case "begin":if(s.phase==="owned"&&legal(s,a.m)){n.phase="prepared";n.ticket++;n.msg=a.m;}break;
   case "admit":if(s.phase==="prepared")n.phase="admitted";break;
   case "commit":if(s.phase==="admitted"){n.phase="committed";n.actor=next[s.msg];}break;
   case "reply":{
    const validGen=a.g===s.g||mutant==="ignore_generation";
    const validTicket=a.t===s.ticket||mutant==="ignore_ticket";
    const validReply=a.r===reply[s.msg]||mutant==="ignore_nominal_reply";
    if((s.phase==="committed"||mutant==="reply_before_commit"&&s.phase==="admitted")&&validGen&&validTicket&&validReply){
     n.phase="owned";n.client=next[s.msg];n.reads+=Number(s.msg==="ReadFile");n.msg="none";
    }break;
   }
   case "cancel":if(["owned","prepared","admitted","committed"].includes(s.phase)){n.phase=mutant==="resurrect_on_cancel"?"owned":"aborted";n.uncertain=["admitted","committed"].includes(s.phase);n.msg="none";}break;
   case "complete":if(s.phase==="owned"&&(s.client==="Closed"||mutant==="complete_early"))n.phase="completed";break;
  }
  return n;
 }
 function check(s,n,a){
  if(n.g!==s.g){
   if(a.k!=="restart"||n.phase!=="idle"||n.client!=="none"||n.actor!=="none"||n.ticket!==0)return "restart revokes; fresh session must be explicit";
  }else{
   if(["aborted","completed"].includes(s.phase)&&key(s)!==key(n))return "terminal state absorption";
   if(n.phase==="owned"&&s.phase!=="owned"){
    if(s.phase==="idle"){if(a.k!=="create")return "explicit fresh session required";}
    else if(s.phase!=="committed"||a.k!=="reply"||a.g!==s.g||a.t!==s.ticket||a.r!==reply[s.msg])return "only correlated committed nominal reply grants authority";
   }
   if(n.actor!==s.actor&&!(a.k==="create"&&s.phase==="idle")&&!(a.k==="commit"&&s.phase==="admitted"&&n.actor===next[s.msg]))return "actor transition only on commit";
   if(a.k==="cancel"&&["owned","prepared","admitted","committed"].includes(s.phase)&&n.phase!=="aborted")return "cancellation retires authority";
   if(a.k==="cancel"&&["admitted","committed"].includes(s.phase)&&!n.uncertain)return "ambiguous outcome remains uncertain";
  }
  if(n.phase==="owned"&&n.client!==n.actor)return "owned client state matches committed actor state";
  if(n.phase==="completed"&&(n.client!=="Closed"||n.actor!=="Closed"))return "completion requires committed close";
  if(n.ticket<0||n.ticket>4||n.reads<0||n.reads>2)return "bounded pilot";
  return null;
 }
 function explore(mutant){
  const seen=new Map([[key(start),[]]]),work=[start],coverage=new Set();let edges=0;
  for(let i=0;i<work.length;i++)for(const a of actions){
   const s=work[i],n=step(s,a,mutant),trace=[...seen.get(key(s)),a];edges++;
   const violation=check(s,n,a);if(violation)return {states:seen.size,edges,violation,trace};
   if(n.phase==="completed"&&n.reads===2)coverage.add("two_reads_then_close");
   if(n.g===1&&n.phase==="completed"&&n.retired)coverage.add("fresh_generation_completion");
   if(n.phase==="aborted"&&n.uncertain)coverage.add("uncertain_abort");
   if(a.k==="reply"&&s.phase==="committed"&&s.g===1&&a.g===0&&a.t===s.ticket&&a.r===reply[s.msg]&&key(s)===key(n))coverage.add("stale_generation_same_ordinal");
   if(a.k==="reply"&&s.phase==="committed"&&a.g===s.g&&a.t<s.ticket&&a.r===reply[s.msg]&&key(s)===key(n))coverage.add("stale_ticket_same_generation");
   if(!seen.has(key(n))){if(seen.size>=10000)throw Error("unknown: state budget exhausted");seen.set(key(n),trace);work.push(n);}
  }
  return {states:seen.size,edges,violation:null,coverage:[...coverage].sort()};
 }
 const reference=explore(null);assert(!reference.violation,"reference invariant failed");assert(reference.coverage.length===5,"vacuous coverage");
 const controls=["ignore_generation","ignore_ticket","ignore_nominal_reply","reply_before_commit","resurrect_on_cancel","complete_early","implicit_restart_authority"].map(mutant=>({mutant,...explore(mutant)}));
 for(const c of controls)assert(c.violation,"undetected mutant "+c.mutant);
 return {scope:"finite host oracle, two incarnations, up to two reads per session, one explicit fresh session after restart; no runtime/liveness proof",reference,controls};
}
console.log(JSON.stringify(verifyIncarnationRefinement(),null,2));

// State invariant composition: known operation failure differs from cancellation.
function verifyResourceStateComposition(){
 const assert=(p,m)=>{if(!p)throw Error(m)}, key=s=>JSON.stringify(s);
 // A closed finite FileSession with a resource bit and two reads. A failed
 // open is known uncommitted, not a timeout; it can leave state unchanged.
 // Abstract events are atomic. No OS file calls, scheduling or implementation proof.
 const start={state:"Unopened",file:false,reads:0,phase:"owned",op:"none",remaining:2,result:"none",revision:0};
 const events=["begin_open","begin_read","begin_close","admit","commit_ok","commit_err","reply","cancel","complete"];
 function transition(s,e,m){
  const n={...s};
  if(e.startsWith("begin_")&&s.phase==="owned"){
   const op=e.slice(6);
   if((op==="open"&&s.state==="Unopened"&&s.remaining>0)||(op==="read"&&s.state==="Opened"&&s.reads<2)||(op==="close"&&s.state==="Opened")){
    n.phase="prepared";n.op=op;n.result="none";
   }
  }else if(e==="admit"&&s.phase==="prepared")n.phase="admitted";
  else if(e==="commit_ok"&&s.phase==="admitted"){
   n.phase="committed";n.result="Ok";n.revision++;
   if(s.op==="open"){n.state="Opened";if(m!=="omit_open_resource")n.file=true;n.remaining--;}
   else if(s.op==="read"){n.reads++;if(m==="read_changes_state")n.state="Closed";}
   else if(s.op==="close"){n.state="Closed";if(m!=="omit_close_resource")n.file=false;}
  }else if(e==="commit_err"&&s.phase==="admitted"&&s.op==="open"){
   n.phase="committed";n.result="Err";n.remaining--;
   if(m==="failed_open_changes_state")n.state="Opened";
  }else if(e==="reply"&&s.phase==="committed"){n.phase="owned";n.op="none";}
  else if(e==="cancel"&&["owned","prepared","admitted","committed"].includes(s.phase)){n.phase="aborted";n.op="none";if(m==="cancel_rolls_back_commit"){n.state="Unopened";n.file=false;}}
  else if(e==="complete"&&s.phase==="owned"&&s.state==="Closed")n.phase="completed";
  return n;
 }
 function check(s,n,e){
  if(n.file!==(n.state==="Opened"))return "protocol state agrees with resource invariant";
  if(n.reads<0||n.reads>2||n.remaining<0||n.remaining>2||n.revision<0||n.revision>4)return "bounded resource accounting";
  if(e==="commit_err"&&s.phase==="admitted"&&s.op==="open"&&(n.state!==s.state||n.file!==s.file||n.revision!==s.revision))return "known failure must not commit state";
  if(e==="commit_ok"&&s.phase==="admitted"&&s.op==="read"&&n.state!==s.state)return "read preserves Opened state";
  if(e==="cancel"&&(n.state!==s.state||n.file!==s.file||n.revision!==s.revision))return "cancellation does not undo committed resource state";
  if(e!=="commit_ok"&&(n.state!==s.state||n.file!==s.file||n.revision!==s.revision))return "commit is exclusive resource transition";
  if(["completed","aborted"].includes(s.phase)&&key(s)!==key(n))return "terminal absorption";
  if(n.phase==="completed"&&(n.state!=="Closed"||n.file))return "complete only after close";
  return null;
 }
 function explore(mutant){
  const seen=new Map([[key(start),[]]]),work=[start],coverage=new Set();let edges=0;
  for(let i=0;i<work.length;i++)for(const e of events){
   const s=work[i],n=transition(s,e,mutant),trace=[...seen.get(key(s)),e];edges++;
   const violation=check(s,n,e);if(violation)return {states:seen.size,edges,violation,trace};
   if(n.phase==="completed"&&n.reads===2)coverage.add("open_read_read_close");
   if(n.phase==="owned"&&n.state==="Unopened"&&n.result==="Err")coverage.add("known_open_error");
   if(n.phase==="owned"&&n.state==="Opened"&&n.remaining===0)coverage.add("retry_success");
   if(n.phase==="aborted"&&n.state==="Opened"&&n.file)coverage.add("cancel_preserves_committed_open");
   if(n.phase==="aborted"&&n.state==="Closed"&&!n.file)coverage.add("cancel_preserves_committed_close");
   if(!seen.has(key(n))){if(seen.size>=10000)throw Error("budget exhausted");seen.set(key(n),trace);work.push(n);}
  }
  return {states:seen.size,edges,violation:null,coverage:[...coverage].sort()};
 }
 const reference=explore(null);assert(reference.violation===null,"reference violation");assert(reference.coverage.length===5,"vacuous model");
 const controls=["omit_open_resource","omit_close_resource","read_changes_state","failed_open_changes_state","cancel_rolls_back_commit"].map(mutant=>({mutant,...explore(mutant)}));
 for(const c of controls)assert(c.violation,"undetected mutant "+c.mutant);
 return {scope:"bounded host composition model; resource bit and protocol state; known failure versus cancellation; no production runtime proof",reference,controls};
}
console.log(JSON.stringify(verifyResourceStateComposition(),null,2));

// Compare graph admission fixed points with independent bounded path existence.
function checkFiniteGraphAdmission(){
 const n=4, vertices=[0,1,2,3], all=vertices.flatMap(a=>vertices.map(b=>[a,b])).filter(([a])=>a!==3);
 // Exhaust all 2^12 directed graphs, including self loops, with terminal 3.
 // Reference uses paths of bounded length 3, independent of fixed-point candidate.
 function path(edges,from,to){
  let frontier=new Set([from]);
  for(let depth=0;depth<n;depth++){
   if(frontier.has(to))return true;
   frontier=new Set(edges.filter(([a])=>frontier.has(a)).map(([,b])=>b));
  }
  return false;
 }
 function candidate(edges,mutant){
  if(!edges.length)return false;
  let reachable=new Set([0]),finish=new Set([3]),changed=true;
  while(changed){
   changed=false;
   for(const [a,b] of edges){
    if(reachable.has(a)&&!reachable.has(b)){reachable.add(b);changed=true;}
    if(finish.has(b)&&!finish.has(a)){finish.add(a);changed=true;}
   }
  }
  return (mutant==="omit_reachability"||reachable.size===n)&&(mutant==="omit_terminal_path"||finish.size===n);
 }
 let accepted=0,rejected=0,checks=0;const controls={omit_reachability:null,omit_terminal_path:null};
 for(let mask=0;mask<(1<<all.length);mask++){
  const edges=all.filter((_,i)=>mask&(1<<i));
  const expected=vertices.every(v=>path(edges,0,v)&&path(edges,v,3));
  if(candidate(edges,null)!==expected)throw Error("reference discrepancy "+mask);
  checks++;if(expected)accepted++;else rejected++;
  for(const m of Object.keys(controls))if(controls[m]===null&&candidate(edges,m)!==expected)controls[m]={mask,edges};
 }
 if(!accepted||!rejected||Object.values(controls).some(x=>x===null))throw Error("vacuous coverage");
 return {scope:"finite graph structure only, four states, fixed initial/terminal, includes self-loops, not liveness or compiler proof",checks,accepted,rejected,controls};
}
console.log(JSON.stringify(checkFiniteGraphAdmission(),null,2));

// Checked bounded generation/sequence counters; exhaustion fails closed.
function verifyBoundedCounterExhaustion(){
 const max=3, start={g:0,t:0,phase:"idle",issued:[],retired:false};
 const events=[{k:"create"},{k:"issue"},{k:"commit"},{k:"cancel"},{k:"restart"}];
 for(let g=0;g<=max;g++)for(let t=1;t<=max;t++)events.push({k:"reply",g,t});
 const key=JSON.stringify;
 function next(s,e,m){
  let n={...s,issued:s.issued.slice()};
  if(s.retired)return n;
  if(e.k==="create"&&s.phase==="idle")n.phase="owned";
  if(e.k==="issue"&&s.phase==="owned"){
   if(s.t===max){if(m==="wrap_ticket"){n.t=1;n.phase="pending";n.issued.push(`${s.g}:1`);}else n.phase="exhausted";}
   else{n.t++;n.phase="pending";n.issued.push(`${n.g}:${n.t}`);}
  }
  if(e.k==="commit"&&s.phase==="pending")n.phase="committed";
  if(e.k==="reply"&&s.phase==="committed"&&e.t===s.t&&(e.g===s.g||m==="ignore_generation"))n.phase="owned";
  if(e.k==="cancel"&&["owned","pending","committed"].includes(s.phase))n.phase="aborted";
  if(e.k==="restart"){
   if(s.g===max){if(m==="wrap_generation"){n.g=0;n.t=0;n.phase="idle";}else{n.retired=true;n.phase="retired";}}
   else{n.g++;n.t=0;n.phase="idle";}
  }
  return n;
 }
 function check(s,n,e){
  if(n.g<s.g||n.g>max||n.t<0||n.t>max)return "counter monotonicity/bounds";
  if(new Set(n.issued).size!==n.issued.length)return "identifier uniqueness";
  if(s.retired&&key(s)!==key(n))return "retirement absorption";
  if(e.k==="issue"&&s.phase==="owned"&&s.t===max&&!s.retired&&n.phase!=="exhausted")return "ticket exhaustion must deny issuance";
  if(e.k==="restart"&&s.g===max&&!n.retired)return "generation exhaustion must retire";
  if(e.k==="reply"&&s.phase==="committed"&&(e.g!==s.g||e.t!==s.t)&&key(s)!==key(n))return "stale reply unchanged";
  if(n.phase==="owned"&&s.phase!=="owned"&&!(e.k==="create"&&s.phase==="idle")&&!(e.k==="reply"&&s.phase==="committed"&&e.g===s.g&&e.t===s.t))return "no spontaneous authority";
  return null;
 }
 function explore(m){
  const seen=new Map([[key(start),[]]]),queue=[start],coverage=new Set();let edges=0;
  for(let i=0;i<queue.length;i++)for(const e of events){
   const s=queue[i],n=next(s,e,m),trace=[...seen.get(key(s)),e];edges++;
   const v=check(s,n,e);if(v)return {states:seen.size,edges,violation:v,trace};
   if(n.phase==="exhausted")coverage.add("ticket_exhaustion");
   if(n.retired)coverage.add("generation_retirement");
   if(e.k==="reply"&&s.phase==="committed"&&e.g<s.g&&e.t===s.t&&key(s)===key(n))coverage.add("old_generation_same_ticket");
   if(e.k==="reply"&&s.phase==="committed"&&e.g===s.g&&e.t===s.t&&n.phase==="owned")coverage.add("valid_reply");
   if(!seen.has(key(n))){if(seen.size>=100000)throw Error("state budget exhausted");seen.set(key(n),trace);queue.push(n);}
  }
  return {states:seen.size,edges,violation:null,coverage:[...coverage].sort()};
 }
 const ref=explore(null);if(ref.violation||ref.coverage.length!==4)throw Error("reference or coverage failed");
 const controls=["wrap_ticket","wrap_generation","ignore_generation"].map(m=>({mutant:m,...explore(m)}));
 if(controls.some(x=>!x.violation))throw Error("undetected mutation");
 return {scope:"finite abstract two-bit counters, one slot, four incarnations, no runtime or unbounded proof",reference:ref,controls};
}
console.log(JSON.stringify(verifyBoundedCounterExhaustion(),null,2));

// Distinct sessions may have equal ticket ordinals; correlation is session-local.
function verifySessionIsolation(){
 const start={slots:[{phase:"owned",ordinal:0},{phase:"owned",ordinal:0}],g:0};
 const events=[];
 for(let s=0;s<2;s++){for(const k of ["issue","commit","cancel"])events.push({k,s});for(let target=0;target<2;target++)for(let g=0;g<2;g++)for(let t=1;t<=2;t++)events.push({k:"reply",s,target,g,t});}
 events.push({k:"restart"});
 const key=JSON.stringify;
 function step(s,e,m){
  const n={g:s.g,slots:s.slots.map(x=>({...x}))};
  if(e.k==="restart"){if(s.g===0){n.g=1;n.slots.forEach(x=>{x.phase="aborted";});}return n;}
  const a=s.slots[e.s],b=n.slots[e.s];
  if(e.k==="issue"&&a.phase==="owned"&&a.ordinal<2){b.ordinal++;b.phase="pending";}
  if(e.k==="commit"&&a.phase==="pending")b.phase="committed";
  if(e.k==="cancel"&&["owned","pending","committed"].includes(a.phase))b.phase="aborted";
  if(e.k==="reply"&&a.phase==="committed"&&e.g===s.g&&e.t===a.ordinal&&(e.target===e.s||m==="ignore_session")){b.phase="owned";if(m==="settle_other"&&s.slots[1-e.s].phase==="committed")n.slots[1-e.s].phase="owned";}
  return n;
 }
 function check(s,n,e){
  if(e.k==="restart"){if(s.g===0&&(n.g!==1||n.slots.some(x=>x.phase!=="aborted")))return "restart revocation";return null;}
  if(key(s.slots[1-e.s])!==key(n.slots[1-e.s]))return "unrelated endpoint mutated";
  const a=s.slots[e.s],b=n.slots[e.s];
  if(a.phase==="aborted"&&key(a)!==key(b))return "retired endpoint resurrection";
  if(e.k==="reply"&&(e.target!==e.s||e.g!==s.g||e.t!==a.ordinal||a.phase!=="committed")&&key(a)!==key(b))return "wrong correlation settled";
  if(b.phase==="owned"&&a.phase!=="owned"&&!(e.k==="reply"&&a.phase==="committed"&&e.target===e.s&&e.g===s.g&&e.t===a.ordinal))return "authority without matching reply";
  return null;
 }
 function explore(m){
  const seen=new Map([[key(start),[]]]),queue=[start],coverage=new Set();let edges=0;
  for(let i=0;i<queue.length;i++)for(const e of events){const s=queue[i],n=step(s,e,m),trace=[...seen.get(key(s)),e];edges++;const v=check(s,n,e);if(v)return {states:seen.size,edges,violation:v,trace};
   if(s.slots.every(x=>x.phase==="committed")&&s.slots[0].ordinal===s.slots[1].ordinal)coverage.add("two_committed_same_ordinal");
   if(e.k==="reply"&&e.target!==e.s&&s.slots[e.s].phase==="committed"&&e.g===s.g&&e.t===s.slots[e.s].ordinal&&key(s)===key(n))coverage.add("cross_session_rejected");
   if(e.k==="reply"&&e.target===e.s&&s.slots[e.s].phase==="committed"&&n.slots[e.s].phase==="owned"&&s.slots[1-e.s].phase==="committed")coverage.add("independent_settlement");
   if(n.g===1&&n.slots.every(x=>x.phase==="aborted"))coverage.add("restart_revokes_both");
   if(!seen.has(key(n))){if(seen.size>=10000)throw Error("budget");seen.set(key(n),trace);queue.push(n);}
  }
  return {states:seen.size,edges,violation:null,coverage:[...coverage].sort()};
 }
 const reference=explore(null),controls=["ignore_session","settle_other"].map(m=>({mutant:m,...explore(m)}));
 if(reference.violation||reference.coverage.length!==4||controls.some(c=>!c.violation))throw Error("model/coverage failed");
 return {scope:"two live sessions, two ticket ordinals each, single actor and one restart revocation; no fresh session after restart or production runtime proof",reference,controls};
}
console.log(JSON.stringify(verifySessionIsolation(),null,2));

// Publication, resource commit and cancellation refinement boundary.
function verifyMailboxCommitBoundary(){
  // One command, one actor generation, at most one publication. The resource
  // effect is monotonic; an admitted command can still finish after cancellation.
  // The trusted scheduler must check generation before applying the effect.
  const start={phase:"owned",queued:false,effect:false,outcome:"none",generation:0,successors:0};
  const events=["prepare","publish","commit","cancel","reply","restart"];
  const key=JSON.stringify;
  function step(s,e,m){
    const n={...s};
    if(e==="prepare"&&s.phase==="owned"&&s.generation===0)n.phase="prepared";
    if(e==="publish"&&s.phase==="prepared"&&s.generation===0){
      n.phase="admitted";n.queued=true;
    }
    if(e==="commit"&&s.queued&&(s.generation===0||m==="stale_commit")){
      n.queued=false;
      if(m!=="commit_without_effect")n.effect=true;
      if(s.phase==="admitted")n.phase="committed";
    }
    if(e==="cancel"&&["prepared","admitted","committed"].includes(s.phase)){
      n.outcome=s.phase==="prepared"?"not_admitted":s.phase==="admitted"?"unknown":"committed";
      if(m==="cancel_claims_not_admitted"&&s.phase==="admitted")n.outcome="not_admitted";
      if(m==="cancel_undoes_effect")n.effect=false;
      n.phase="retired";
    }
    if(e==="reply"&&(s.phase==="committed"||m==="reply_on_admission"&&s.phase==="admitted")){
      n.phase="success";n.successors++;
    }
    if(e==="restart"&&s.generation===0){
      n.generation=1;n.phase="retired";
      if(m!=="stale_commit")n.queued=false;
    }
    return n;
  }
  function check(s,n,e){
    if(n.phase==="committed"&&!n.effect)return "commit marker must correspond to resource effect";
    if(n.outcome==="not_admitted"&&(n.effect||n.queued))return "non-admission cannot conceal published work";
    if(n.outcome==="committed"&&!n.effect)return "committed cancellation outcome requires effect";
    if(s.effect&&!n.effect)return "cancellation cannot undo committed effect";
    if(n.successors>s.successors&&(!s.effect||s.phase!=="committed"||s.generation!==0))return "reply requires correlated committed effect";
    if(n.successors>1)return "one successor only";
    if(s.generation!==0&&!s.effect&&n.effect)return "stale generation cannot apply effect";
    if(s.phase==="retired"&&n.phase!=="retired")return "retired authority cannot reappear";
    return null;
  }
  function explore(m){
    const seen=new Map([[key(start),[]]]),q=[start],cover=new Set();let edges=0;
    for(let i=0;i<q.length;i++)for(const e of events){
      const s=q[i],n=step(s,e,m),trace=[...seen.get(key(s)),e];edges++;
      const v=check(s,n,e);if(v)return {states:seen.size,edges,violation:v,trace};
      if(n.outcome==="not_admitted")cover.add("known_no_publication");
      if(n.outcome==="unknown"&&!n.effect)cover.add("unknown_no_effect_yet");
      if(n.outcome==="unknown"&&n.effect)cover.add("unknown_later_effect");
      if(n.outcome==="committed")cover.add("known_committed");
      if(n.successors===1)cover.add("successful_reply");
      if(s.queued&&e==="restart"&&!n.queued)cover.add("restart_fences_queued_work");
      if(!seen.has(key(n))){if(seen.size>=1000)throw Error("state budget");seen.set(key(n),trace);q.push(n);}
    }
    return {states:seen.size,edges,violation:null,coverage:[...cover].sort()};
  }
  const reference=explore(null),controls=["commit_without_effect","cancel_claims_not_admitted","cancel_undoes_effect","reply_on_admission","stale_commit"].map(m=>({mutant:m,...explore(m)}));
  if(reference.violation||reference.coverage.length!==6||controls.some(c=>!c.violation))throw Error("model/coverage failure");
  return {scope:"finite single-command abstract publication/effect/retirement model; atomic commit and epoch-fenced dispatch assumptions, not mailbox implementation proof",reference,controls};
}
console.log(JSON.stringify(verifyMailboxCommitBoundary(),null,2));
