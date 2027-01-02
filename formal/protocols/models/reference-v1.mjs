// Two participants, two bounded reliable FIFO channels, finite alphabets; no fairness, partitions, unbounded liveness or compiler proof. Complements synchronous atto-source.rs#1439 and projection atto-spec#525.
// Run with Node.js: node models/reference-v1.mjs
function asyncProduct(left,right,capacity,budget){
 if(!Number.isInteger(capacity)||capacity<1||capacity>3||!Number.isInteger(budget)||budget<1||budget>10000)throw Error("bounds");
 function validate(m){
  if(!m||!Object.hasOwn(m,"s")||Object.keys(m).length>16)throw Error("states");
  let edges=0;for(const v of Object.values(m)){
   if(!v||!Array.isArray(v.edges)||(v.done!==undefined&&typeof v.done!=="boolean")||(v.done&&v.edges.length))throw Error("state");
   edges+=v.edges.length;if(edges>64)throw Error("edge bound");
   for(const e of v.edges)if(!e||!["send","receive"].includes(e.dir)||!["a","b"].includes(e.msg)||typeof e.to!=="string"||!Object.hasOwn(m,e.to))throw Error("edge");
  }
 }
 validate(left);validate(right);
 const start=["s","s",[],[]],key=s=>JSON.stringify(s),seen=new Set([key(start)]),todo=[start],deadlocks=[],orphans=[];let complete=0;const graph=new Map(),terminals=new Set();
 for(let i=0;i<todo.length;i++){
  const state=todo[i],[a,b,ab,ba]=state,x=left[a],y=right[b];
  if(x.done&&y.done){graph.set(key(state),new Set());if(ab.length||ba.length)orphans.push(state);else {complete++;terminals.add(key(state));}continue;}
  const next=[];
  for(let role=0;role<2;role++)for(const e of (role===0?x:y).edges){
   const out=role===0?ab:ba,inc=role===0?ba:ab;
   if(e.dir==="send"&&out.length>=capacity)continue;
   if(e.dir==="receive"&&inc[0]!==e.msg)continue;
   const n=[a,b,[...ab],[...ba]];n[role]=e.to;
   if(e.dir==="send")n[role+2].push(e.msg);else n[3-role].shift();
   next.push(n);
  }
  graph.set(key(state),new Set(next.map(key)));if(!next.length)deadlocks.push(state);
  for(const n of next){const k=key(n);if(!seen.has(k)){if(seen.size===budget)return {status:"unknown",states:seen.size,deadlocks,orphans,complete};seen.add(k);todo.push(n);}}
 }
 return {status:"exhausted",states:seen.size,deadlocks,orphans,complete,progress:classifyProgress(graph,terminals),failureWitness:failureWitness(graph,key(start),terminals)};
}
function protocolTest(){
 const check=(p,m)=>{if(!p)throw Error(m)},e=(dir,msg,to)=>({dir,msg,to}),end={done:true,edges:[]};
 const l={s:{edges:[e("send","a","w")]},w:{edges:[e("receive","b","d")]},d:end},r={s:{edges:[e("receive","a","w")]},w:{edges:[e("send","b","d")]},d:end};
 let z=asyncProduct(l,r,1,100);check(z.status==="exhausted"&&z.complete===1&&!z.deadlocks.length&&!z.orphans.length,"request response");check(!z.progress.cannotFinish.length&&!z.progress.notGuaranteed.length,"request response progresses");
 const both={s:{edges:[e("send","a","w")]},w:{edges:[e("send","b","d")]},d:end};
 z=asyncProduct(both,both,1,100);check(z.deadlocks.length>0,"capacity deadlock");
 z=asyncProduct(both,both,2,100);check(z.orphans.length>0&&!z.deadlocks.length,"orphan messages");
 const recv={s:{edges:[e("receive","b","d")]},d:end};
 z=asyncProduct({s:{edges:[e("send","a","d")]},d:end},recv,1,100);check(z.deadlocks.length===1,"FIFO wrong head");
 z=asyncProduct(l,r,1,1);check(z.status==="unknown"&&!Object.hasOwn(z,"progress"),"budget exhaustion");
 const loop={s:{edges:[e("send","a","s"),e("receive","a","s")]}};
 z=asyncProduct(loop,loop,1,100);check(z.status==="exhausted"&&!z.complete&&z.progress.cannotFinish.length===z.states,"cyclic exploration is not termination proof");
 let rejects=0;for(const args of [[l,r,0,100],[{...l,w:{edges:[e("receive","b","missing")]}},r,1,100]])try{asyncProduct(...args)}catch{rejects++}check(rejects===2,"invalid inputs");
 return 8;
}
console.log(JSON.stringify({cases:protocolTest(),evidence:'finite_host_model_only'}));

// Graph progress classifier; no fairness assumption or unbounded liveness theorem.
function classifyProgress(graph,terminals){
 // All nodes and successors must be present; only call after complete exploration.
 const reverse=new Map([...graph.keys()].map(k=>[k,new Set()]));
 for(const [k,ns] of graph)for(const n of ns){if(!reverse.has(n))throw Error("incomplete graph");reverse.get(n).add(k)}
 const canFinish=new Set(terminals),work=[...terminals];
 for(const k of terminals)if(!graph.has(k)||graph.get(k).size)throw Error("invalid terminal");
 for(let i=0;i<work.length;i++)for(const p of reverse.get(work[i]))if(!canFinish.has(p)){canFinish.add(p);work.push(p)}
 // Least fixed point of universal predecessor: finite successful termination on every maximal path (no fairness assumed).
 const allFinish=new Set(terminals),todo=[...terminals],remaining=new Map([...graph].map(([k,v])=>[k,v.size]));
 for(let i=0;i<todo.length;i++)for(const p of reverse.get(todo[i])){remaining.set(p,remaining.get(p)-1);if(remaining.get(p)===0&&!allFinish.has(p)){allFinish.add(p);todo.push(p)}}
 return {cannotFinish:[...graph.keys()].filter(k=>!canFinish.has(k)).sort(),notGuaranteed:[...graph.keys()].filter(k=>!allFinish.has(k)).sort()};
}
function progressTests(){
 const check=(x,m)=>{if(!x)throw Error(m)},g=o=>new Map(Object.entries(o).map(([k,v])=>[k,new Set(v)]));
 let r=classifyProgress(g({s:["t"],t:[]}),new Set(["t"]));check(!r.cannotFinish.length&&!r.notGuaranteed.length,"forced completion");
 r=classifyProgress(g({s:["s","t"],t:[]}),new Set(["t"]));check(!r.cannotFinish.length&&r.notGuaranteed.join()==="s","possible not inevitable");
 r=classifyProgress(g({s:["u","t"],u:["u"],t:[]}),new Set(["t"]));check(r.cannotFinish.join()==="u"&&r.notGuaranteed.join()==="s,u","closed cycle");
 r=classifyProgress(g({s:["d"],d:[]}),new Set());check(r.cannotFinish.length===2&&r.notGuaranteed.length===2,"dead end");
 let reject=false;try{classifyProgress(g({s:["absent"]}),new Set())}catch{reject=true}check(reject,"partial graph rejected");
 return 5;
}
console.log(JSON.stringify({cases:progressTests(),evidence:'finite_host_model_only'}));

// Independent simple-path oracle: a repeated vertex witnesses a possible infinite
// path; a non-success sink witnesses failed termination. No fairness assumption.
function exhaustiveProgressTests() {
 const check=(ok,m)=>{if(!ok)throw Error(m)};
 const names=["a","b","c"];let comparisons=0;
 for(let mask=0;mask<512;mask++){
  const graph=new Map(names.map((x,i)=>[x,new Set(names.filter((_,j)=>mask&(1<<(3*i+j))))]));
  const sinks=names.filter(x=>!graph.get(x).size);
  for(let tmask=0;tmask<(1<<sinks.length);tmask++){
   const terminals=new Set(sinks.filter((_,i)=>tmask&(1<<i)));
   function paths(x,ancestors){
    if(terminals.has(x))return [true,true];
    if(ancestors.has(x)||!graph.get(x).size)return [false,false];
    const next=new Set([...ancestors,x]);
    const results=[...graph.get(x)].map(y=>paths(y,next));
    return [results.some(r=>r[0]),results.every(r=>r[1])];
   }
   const actual=classifyProgress(graph,terminals);
   for(const x of names){
    const [some,all]=paths(x,new Set());
    check(actual.cannotFinish.includes(x)===!some,"possible termination disagreement");
    check(actual.notGuaranteed.includes(x)===!all,"inevitable termination disagreement");
    comparisons++;
   }
  }
 }
 return comparisons;
}
console.log(JSON.stringify({progress_graph_comparisons:exhaustiveProgressTests(),evidence:"finite_host_model_only"}));

// Failure witness paths in the finite progress graph; no fairness assumption.
function failureWitness(graph,start,success){
 // Finite directed graph; returns a shortest unsuccessful sink path or a reachable lasso.
 if(!(graph instanceof Map)||graph.size>10000||!graph.has(start)||!(success instanceof Set))throw Error("invalid graph");
 let edgeCount=0;for(const [k,ns] of graph){if(!(ns instanceof Set))throw Error("invalid successors");edgeCount+=ns.size;if(edgeCount>640000)throw Error("edge budget");for(const n of ns)if(!graph.has(n))throw Error("partial graph");if(success.has(k)&&ns.size)throw Error("nonterminal success")}
 for(const t of success)if(!graph.has(t))throw Error("unknown terminal");
 const parent=new Map([[start,null]]),queue=[start];
 const pathTo=k=>{const out=[];while(k!==null){out.push(k);k=parent.get(k)}return out.reverse()};
 for(let i=0;i<queue.length;i++){const k=queue[i],ns=graph.get(k);if(!ns.size&&!success.has(k))return {kind:"unsuccessful_sink",path:pathTo(k)};for(const n of ns)if(!parent.has(n)){parent.set(n,k);queue.push(n)}}
 // Iterative DFS detects a back edge to an active vertex; bounded without recursive stack growth.
 const done=new Set(),active=new Map(),stack=[];
 const push=k=>{active.set(k,stack.length);stack.push({k,it:graph.get(k).values()})};
 push(start);
 while(stack.length){const top=stack[stack.length-1],n=top.it.next();if(n.done){done.add(top.k);active.delete(top.k);stack.pop();continue}
  if(active.has(n.value)){const j=active.get(n.value),vertices=stack.map(x=>x.k);return {kind:"nonterminating_cycle",prefix:vertices.slice(0,j+1),cycle:[...vertices.slice(j),n.value]}}
  if(!done.has(n.value))push(n.value)
 }
 return {kind:"none"};
}
function witnessTests(){
 const check=(x,m)=>{if(!x)throw Error(m)},g=o=>new Map(Object.entries(o).map(([k,v])=>[k,new Set(v)]));
 let r=failureWitness(g({s:["t"],t:[]}),"s",new Set(["t"]));check(r.kind==="none","successful");
 r=failureWitness(g({s:["t","d"],t:[],d:[]}),"s",new Set(["t"]));check(r.kind==="unsuccessful_sink"&&r.path.join()==="s,d","sink path");
 r=failureWitness(g({s:["a"],a:["b"],b:["a","t"],t:[]}),"s",new Set(["t"]));check(r.kind==="nonterminating_cycle"&&r.prefix.join()==="s,a"&&r.cycle.join()==="a,b,a","lasso");
 r=failureWitness(g({s:["s","t"],t:[]}),"s",new Set(["t"]));check(r.kind==="nonterminating_cycle"&&r.cycle.join()==="s,s","self-loop");
 let n=0;const names=["a","b","c"];
 for(let mask=0;mask<512;mask++){
 const graph=new Map(names.map((x,i)=>[x,new Set(names.filter((_,j)=>mask&(1<<(3*i+j))))])),sinks=names.filter(x=>!graph.get(x).size);
 for(let tm=0;tm<(1<<sinks.length);tm++){const terminals=new Set(sinks.filter((_,i)=>tm&(1<<i)));
 for(const s of names){const w=failureWitness(graph,s,terminals);const expected=classifyProgress(graph,terminals).notGuaranteed.includes(s);check((w.kind!=="none")===expected,"classifier agreement");const valid=p=>p.every((k,i)=>!i||graph.get(p[i-1]).has(k));
 if(w.kind==="unsuccessful_sink")check(w.path[0]===s&&valid(w.path)&&!graph.get(w.path.at(-1)).size&&!terminals.has(w.path.at(-1)),"valid sink");
 if(w.kind==="nonterminating_cycle")check(w.prefix[0]===s&&valid(w.prefix)&&valid(w.cycle)&&w.prefix.at(-1)===w.cycle[0]&&w.cycle[0]===w.cycle.at(-1),"valid lasso");n++}
 }}
 return {comparisons:n,examples:4};
}
console.log(JSON.stringify({cases:witnessTests(),evidence:'finite_host_model_only'}));

// Peer-indexed extension of the two-role reference. Reliable per-pair FIFO,
// bounded capacity, no cancellation, fairness, shared mailbox or compiler claim.
function asyncPeers(roles,capacity,budget){
 const n=roles.length;
 if(!Array.isArray(roles)||![2,3].includes(n)||!Number.isInteger(capacity)||capacity<1||capacity>3||!Number.isInteger(budget)||budget<1||budget>10000)throw Error("bounds");
 let edgeCount=0;
 for(let i=0;i<n;i++){
  const m=roles[i];if(!m||typeof m!=="object"||Array.isArray(m)||!Object.hasOwn(m,"s")||Object.keys(m).length>16)throw Error("states");
  for(const v of Object.values(m)){
   if(!v||!Array.isArray(v.edges)||(v.done!==undefined&&typeof v.done!=="boolean")||(v.done&&v.edges.length))throw Error("state");
   edgeCount+=v.edges.length;if(edgeCount>64)throw Error("edge budget");
   for(const e of v.edges)if(!e||!["send","receive"].includes(e.dir)||!["a","b"].includes(e.msg)||!Number.isInteger(e.peer)||e.peer<0||e.peer>=n||e.peer===i||typeof e.to!=="string"||!Object.hasOwn(m,e.to))throw Error("edge");
  }
 }
 const start=[roles.map(()=> "s"),Array.from({length:n*n},()=>[])],key=JSON.stringify;
 const seen=new Set([key(start)]),todo=[start],graph=new Map(),terminals=new Set(),deadlocks=[],orphans=[];
 for(let i=0;i<todo.length;i++){
  const state=todo[i],[pcs,queues]=state,local=roles.map((m,j)=>m[pcs[j]]),next=[];
  if(local.every(v=>v.done)){
   if(queues.some(q=>q.length))orphans.push(state);else terminals.add(key(state));
  }else{
   for(let role=0;role<n;role++)for(const e of local[role].edges){
    const slot=e.dir==="send"?role*n+e.peer:e.peer*n+role,q=queues[slot];
    if(e.dir==="send"?q.length>=capacity:q[0]!==e.msg)continue;
    const p=pcs.slice(),qs=queues.map(q=>q.slice());p[role]=e.to;
    if(e.dir==="send")qs[slot].push(e.msg);else qs[slot].shift();
    next.push([p,qs]);
   }
   if(!next.length)deadlocks.push(state);
  }
  graph.set(key(state),new Set(next.map(key)));
  for(const s of next){const k=key(s);if(!seen.has(k)){
   if(seen.size===budget)return {status:"unknown",states:seen.size,deadlocks,orphans,complete:terminals.size};
   seen.add(k);todo.push(s);
  }}
 }
 return {status:"exhausted",states:seen.size,deadlocks,orphans,complete:terminals.size,progress:classifyProgress(graph,terminals),failureWitness:failureWitness(graph,key(start),terminals)};
}
function peerTests(){
 const check=(ok,m)=>{if(!ok)throw Error(m)},e=(dir,peer,msg,to)=>({dir,peer,msg,to}),d={done:true,edges:[]};
 const a={s:{edges:[e("send",1,"a","w")]},w:{edges:[e("receive",2,"b","d")]},d};
 const b={s:{edges:[e("receive",0,"a","w")]},w:{edges:[e("send",2,"a","d")]},d};
 const c={s:{edges:[e("receive",1,"a","w")]},w:{edges:[e("send",0,"b","d")]},d};
 let z=asyncPeers([a,b,c],1,100);check(z.complete===1&&z.status==="exhausted"&&!z.progress.notGuaranteed.length,"three-role ring");
 const waiting=Array.from({length:3},(_,i)=>({s:{edges:[e("receive",(i+2)%3,"a","d")]},d}));
 z=asyncPeers(waiting,1,100);check(z.deadlocks.length===1&&z.failureWitness.kind==="unsuccessful_sink","circular receive");
 const sending=Array.from({length:3},(_,i)=>({s:{edges:[e("send",(i+1)%3,"a","d")]},d}));
 z=asyncPeers(sending,1,100);check(z.orphans.length===1&&!z.complete,"orphan ring");
 // A message from actor 0 cannot satisfy actor 2's receive from actor 1.
 const wrong=[{s:{edges:[e("send",2,"a","d")]},d},{s:d},{s:{edges:[e("receive",1,"a","d")]},d}];
 z=asyncPeers(wrong,1,100);check(z.deadlocks.length===1&&!z.complete,"peer identity");
 const fifo=[{s:{edges:[e("send",2,"a","w")]},w:{edges:[e("send",2,"b","d")]},d},{s:d},{s:{edges:[e("receive",0,"b","d")]},d}];
 z=asyncPeers(fifo,2,100);check(z.deadlocks.length===1&&!z.complete,"FIFO head");
 z=asyncPeers([a,b,c],1,1);check(z.status==="unknown"&&!Object.hasOwn(z,"progress")&&!Object.hasOwn(z,"failureWitness"),"budget fail closed");
 const cyclic=Array.from({length:3},(_,i)=>({s:{edges:[e("send",(i+1)%3,"a","s"),e("receive",(i+2)%3,"a","s")]}}));
 z=asyncPeers(cyclic,1,100);check(z.status==="exhausted"&&!z.complete&&z.progress.cannotFinish.length===z.states,"no fairness");
 let rejected=0;for(const args of [[[a,b,c],0,100],[[a],1,100],[[{s:{edges:[e("send",0,"a","s")]}},b,c],1,100],[[{s:{edges:[e("send",3,"a","s")]}},b,c],1,100],[[{s:{edges:[e("send",1,"a","missing")]}},b,c],1,100]])try{asyncPeers(...args)}catch{rejected++}
 check(rejected===5,"invalid inputs");
 // Independent prior two-party implementation remains unchanged.
 // Enumerate one-state loops or one-step terminal transitions, plus immediate done.
 const choices=[{s:d},...["send","receive"].flatMap(dir=>["a","b"].flatMap(msg=>["s","d"].map(to=>({s:{edges:[{dir,msg,to}]},d}))))];
 let comparisons=0;
 const tag=(m,peer)=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,{...v,edges:v.edges.map(edge=>({...edge,peer}))}]));
 for(const l of choices)for(const r of choices)for(let cap=1;cap<=3;cap++){
  const x=asyncProduct(l,r,cap,10000),y=asyncPeers([tag(l,1),tag(r,0)],cap,10000);
  check(x.status==="exhausted"&&y.status==="exhausted","complete comparison");
  for(const k of ["states","complete"])check(x[k]===y[k],"two-party "+k);
  for(const k of ["deadlocks","orphans"])check(x[k].length===y[k].length,"two-party "+k);
  for(const k of ["cannotFinish","notGuaranteed"])check(x.progress[k].length===y.progress[k].length,"two-party "+k);
  check(x.failureWitness.kind===y.failureWitness.kind,"two-party witness");
  comparisons++;
 }
 return {cases:12,two_party_comparisons:comparisons};
}
console.log(JSON.stringify({peer_product:peerTests(),evidence:"finite_host_model_only"}));
