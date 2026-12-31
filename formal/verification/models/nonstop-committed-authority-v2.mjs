// Fixed-membership symbolic authority reference. Trusted decoded records and authenticated provenance assumed.
export function createAuthorityReference(){
 const members=["n1","n2","n3"],limit=8;
 const own=(o,k)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.hasOwn(o,k);
 const str=x=>typeof x==="string"&&x.length>0&&x.length<=128;
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 const scopeFields=["tenant","cluster","namespace","actor","incarnation"];
 const has=(o,ks)=>ks.every(k=>own(o,k));
 const scopeOK=o=>has(o,scopeFields)&&scopeFields.every(k=>str(o[k]));
 const scope=o=>scopeFields.map(k=>o[k]);
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const fixed=(o,ks)=>has(o,ks)&&Object.keys(o).length===ks.length;
 const dense=xs=>Array.isArray(xs)&&Array.from({length:xs.length},(_,i)=>Object.hasOwn(xs,i)).every(Boolean);
 const config="fixed-n1-n2-n3-v1";
 const common=["kind","scope","config","term","index","prior","owner","epoch"];
 const grantFields=[...common,"previousOwner","previousEpoch"];
 const commandFields=[...common,"client","id","delta"];
 function init(s){
  if(!scopeOK(s))throw Error("invalid scope");
  return {scope:scope(s),config,term:0,index:0,prefix:"genesis",owner:null,epoch:0,value:0,receipts:[],outbox:[]};
 }
 function encode(e){
  if(!e||!Array.isArray(e.scope)||e.scope.length!==5||!dense(e.scope)||!e.scope.every(str)||!str(e.config)||
     !integer(e.term)||!e.term||!integer(e.index)||!e.index||e.index>limit||typeof e.prior!=="string"||
     e.prior.length>65536||!members.includes(e.owner)||!integer(e.epoch)||!e.epoch)return null;
  const a=[e.kind,e.scope,e.config,e.term,e.index,e.prior,e.owner,e.epoch];
  if(e.kind==="grant"&&fixed(e,grantFields)&&integer(e.previousEpoch)&&(e.previousOwner===null||members.includes(e.previousOwner)))return JSON.stringify([...a,e.previousOwner,e.previousEpoch]);
  if(e.kind==="command"&&fixed(e,commandFields)&&str(e.client)&&str(e.id)&&[-1,1].includes(e.delta))return JSON.stringify([...a,e.client,e.id,e.delta]);
  return null;
 }
 const ballot=e=>JSON.stringify(["election",e.scope,e.config,e.term,e.owner]);
 function quorum(records,expected){
  return Array.isArray(records)&&records.length>=2&&records.length<=3&&dense(records)&&records.every(r=>fixed(r,["member","binding","durable"])&&members.includes(r.member)&&r.durable===true&&r.binding===expected)&&new Set(records.map(r=>r.member)).size===records.length;
 }
 function certificates(e,ids=["n1","n2"]){
  const make=binding=>ids.map(member=>({member,binding,durable:true}));
  return {votes:make(ballot(e)),acks:make(encode(e))};
 }
 function entry(s,kind,extra){
  return {kind,scope:s.scope.slice(),config:s.config,term:s.term,index:s.index+1,prior:s.prefix,owner:s.owner,epoch:s.epoch,...extra};
 }
 function apply(s,e,c){
  const deny=why=>({state:s,ok:false,why});
  const b=encode(e);
  if(b===null||!equal(e.scope,s.scope)||e.config!==s.config)return deny("invalid-entry");
  if(e.index!==s.index+1||e.prior!==s.prefix||e.term<s.term)return deny("stale-prefix");
  if(!c||!quorum(c.votes,ballot(e))||!quorum(c.acks,b))return deny("no-bound-quorum");
  if(e.kind==="grant"){
   if(e.previousEpoch!==s.epoch||e.previousOwner!==s.owner||s.epoch===Number.MAX_SAFE_INTEGER||e.epoch!==s.epoch+1||
      (e.term===s.term&&e.owner!==s.owner))return deny("invalid-grant");
   return {ok:true,state:{...s,owner:e.owner,epoch:e.epoch,term:e.term,index:e.index,prefix:b}};
  }
  if(s.owner===null||e.owner!==s.owner||e.epoch!==s.epoch||e.term!==s.term)return deny("stale-fence");
  const k=JSON.stringify([e.client,e.id]),old=s.receipts.find(r=>r.key===k);
  if(old&&old.delta!==e.delta)return deny("id-payload-conflict");
  const value=old?s.value:s.value+e.delta;
  if(!Number.isSafeInteger(value))return deny("value-overflow");
  const result=old?old.result:value;
  const r={key:k,delta:e.delta,result};
  return {ok:true,duplicate:!!old,result,state:{...s,index:e.index,prefix:b,value,receipts:old?s.receipts:[...s.receipts,r],outbox:old?s.outbox:[...s.outbox,r]}};
 }
 function recover(initial,history,anchor){
  // The anchor is independently trusted and nonrollbackable; it is NOT
  // obtained from the untrusted history. Replay only its committed prefix.
  if(!initial||initial.index!==0||initial.prefix!=="genesis"||!anchor||
     !integer(anchor.index)||anchor.index>limit||!equal(anchor.scope,initial.scope)||
     anchor.config!==initial.config||typeof anchor.prefix!=="string"||
     !Array.isArray(history)||history.length<anchor.index)return null;
  let state=initial;
  for(let i=0;i<anchor.index;i++){
   if(!Object.hasOwn(history,i)||!fixed(history[i],["entry","certificate"]))return null;
   const item=history[i],r=apply(state,item.entry,item.certificate);
   if(!r.ok)return null;
   state=r.state;
  }
  return state.index===anchor.index&&state.prefix===anchor.prefix?state:null;
 }
 return {init,entry,apply,certificates,encode,recover};
}
export function verifyBoundAuthority(){
 const {init,entry,apply,certificates,recover}=createAuthorityReference();
 const assert=(x,m)=>{if(!x)throw Error(m)};
 const a=init({tenant:"t",cluster:"c",namespace:"ns",actor:"a",incarnation:"i"});
 const grant=(s,term,owner)=>entry(s,"grant",{term,owner,epoch:s.epoch+1,previousEpoch:s.epoch,previousOwner:s.owner});
 const command=(s,client,id,delta)=>entry(s,"command",{client,id,delta});
 let checks=0,rejections=0,accepts=0;
 function check(s,e,c,ok,why){
  const before=JSON.stringify(s),r=apply(s,e,c);
  assert(r.ok===ok,why+": "+r.why);assert(JSON.stringify(s)===before,"mutated input");
  if(!ok){assert(r.state===s,"rejection changed state");rejections++;}
  else{assert(r.state.index===s.index+1,"index not advanced");assert(r.state.value===r.state.receipts.reduce((v,x)=>v+x.delta,0),"state/receipt divergence");assert(JSON.stringify(r.state.receipts)===JSON.stringify(r.state.outbox),"outbox divergence");accepts++;}
  checks++;return r;
 }
 const g=grant(a,1,"n1"), gc=certificates(g);
 check(a,g,{votes:gc.votes,acks:[]},false,"election alone");
 const s=check(a,g,gc,true,"grant").state;
 check(s,grant(s,2,"n2"),gc,false,"old certificate on new grant");
 check(s,grant(s,1,"n2"),certificates(grant(s,1,"n2")),false,"same term competing owner");
 const e=command(s,"client-a","x",1),c=certificates(e);
 const t=check(s,e,c,true,"fresh command").state;
 for(const field of ["scope","config","term","index","prior","owner","epoch","client","id","delta"]){
  const values={scope:["other",...e.scope.slice(1)],config:"foreign",term:2,index:3,prior:"foreign",owner:"n2",epoch:2,client:"client-b",id:"y",delta:-1};
  check(s,{...e,[field]:values[field]},c,false,"substitution "+field);
 }
 for(const bad of [[null,c.acks[1]],[c.acks[0],c.acks[0]],[{...c.acks[0],member:"outsider"},c.acks[1]],[{...c.acks[0],durable:false},c.acks[1]]]){
  check(s,e,{votes:c.votes,acks:bad},false,"invalid ack");
 }
 for(const field of ["votes","acks"]){
  for(const n of [2,3])for(let hole=0;hole<n;hole++){
   const records=certificates(e,["n1","n2","n3"])[field].slice(0,n);
   delete records[hole];
   check(s,e,{...c,[field]:records},false,"sparse "+field);
  }
 }
 check(s,Object.create(e),c,false,"inherited command");
 check(s,{...e,result:999},c,false,"caller-supplied result");
 check(t,e,c,false,"stale index");
 const retry=command(t,"client-a","x",1),r=check(t,retry,certificates(retry),true,"retry");
 assert(r.duplicate&&r.result===1&&r.state.outbox.length===1,"retry duplicated effect");
 const conflict=command(r.state,"client-a","x",-1);
 check(r.state,conflict,certificates(conflict),false,"conflicting id");
 const peer=command(r.state,"client-b","x",1);
 const u=check(r.state,peer,certificates(peer),true,"separate client").state;
 const move=grant(u,2,"n2"),v=check(u,move,certificates(move),true,"takeover").state;
 const stale={...command(v,"client-a","z",1),owner:"n1",epoch:1,term:1};
 check(v,stale,certificates(stale),false,"old owner");
 const again=command(v,"client-a","x",1),q=check(v,again,certificates(again),true,"retry after takeover");
 assert(q.duplicate&&q.result===1&&q.state.value===2&&q.state.outbox.length===2,"migration lost dedup");
 for(let mask=0;mask<8;mask++){
  const ids=["n1","n2","n3"].filter((_,i)=>mask&(1<<i));
  check(s,e,certificates(e,ids),ids.length>=2,"quorum mask");
 }
 const history=[{entry:g,certificate:gc},{entry:e,certificate:c}];
 const anchor={scope:t.scope,config:t.config,index:t.index,prefix:t.prefix};
 const recovered=recover(a,history,anchor);
 assert(JSON.stringify(recovered)===JSON.stringify(t),"committed recovery mismatch");
 assert(recover(a,history.slice(0,1),anchor)===null,"truncated prefix");
 assert(recover(a,[history[0],{entry:{...e,delta:-1},certificate:c}],anchor)===null,"changed entry");
 const fork={...e,delta:-1},forkHistory=[history[0],{entry:fork,certificate:certificates(fork)}];
 assert(recover(a,forkHistory,anchor)===null,"different certified history");
 assert(recover(a,history,{...anchor,scope:["other",...anchor.scope.slice(1)]})===null,"foreign anchor");
 assert(recover(a,history,{...anchor,config:"foreign"})===null,"foreign configuration");
 assert(recover(a,history,{...anchor,prefix:"old"})===null,"wrong committed prefix");
 const sparseHistory=[history[0]]; sparseHistory.length=2;
 assert(recover(a,sparseHistory,anchor)===null,"sparse history");
 assert(JSON.stringify(recover(a,[...history,null],anchor))===JSON.stringify(t),"uncommitted suffix published");
 return {status:"PASS",checks,accepts,rejections,recoveryChecks:9,scope:"fixed membership, trusted authenticated records, canonical symbolic binding, atomic immutable state, at most eight entries; no cryptography or network/real storage proof"};
}
console.log(JSON.stringify(verifyBoundAuthority()));
