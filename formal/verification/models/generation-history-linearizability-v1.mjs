// MODEL_ONLY: completed operations with distinct logical event timestamps, <=12 operations.
// Trusted trace inputs, monotonic route identities and non-reusable lease IDs.
// A witness is not evidence that a backend produced or faithfully captured this history.
function checkHistory(history) {
  if (!Array.isArray(history) || history.length > 12) throw Error("history size");
  const ops = { publish:2, acquire:2, derive:2, suspend:1, resume:1, cancel:1, settle:1, reclaim:1 };
  const stamps = new Set();
  for (const x of history) {
    if (!Object.hasOwn(ops,x.op) || !Array.isArray(x.args) || x.args.length !== ops[x.op] ||
        !x.args.every(a=>Number.isSafeInteger(a)&&a>0) || !Number.isSafeInteger(x.start) ||
        !Number.isSafeInteger(x.end) || x.start<0 || x.end<=x.start ||
        stamps.has(x.start)||stamps.has(x.end)||!["ok","denied"].includes(x.result)) throw Error("invalid history");
    stamps.add(x.start);stamps.add(x.end);
  }
  const n=history.length, full=(1<<n)-1;
  const before=history.map(x=>history.reduce((m,y,j)=>y.end<x.start?m|(1<<j):m,0));
  const bad=new Set();
  function advance(s,x) {
    let t={route:s.route, leases:s.leases.map(a=>a.slice()), used:s.used.slice(), dead:s.dead.slice()};
    let [a,b]=x.args, i=t.leases.findIndex(y=>y[0]===a), lease=t.leases[i];
    let ok=false;
    function admit(token,g){if(t.used.includes(token))return false;t.used.push(token);t.used.sort((x,y)=>x-y);t.leases.push([token,g,"active"]);t.leases.sort((x,y)=>x[0]-y[0]);return true}
    switch(x.op){
      case "publish": if(a===t.route&&b===a+1){t.route=b;ok=true}break;
      case "acquire":if(a===t.route)ok=admit(b,a);break;
      case "derive":if(lease&&lease[2]!=="cancelled")ok=admit(b,lease[1]);break;
      case "suspend":if(lease?.[2]==="active"){lease[2]="suspended";ok=true}break;
      case "resume":if(lease?.[2]==="suspended"){lease[2]="active";ok=true}break;
      case "cancel":if(lease&&lease[2]!=="cancelled"){lease[2]="cancelled";ok=true}break;
      case "settle":if(lease){t.leases.splice(i,1);ok=true}break;
      case "reclaim":if(a<t.route&&!t.dead.includes(a)&&!t.leases.some(y=>y[1]===a)){t.dead.push(a);t.dead.sort((x,y)=>x-y);ok=true}break;
    }
    return [ok?"ok":"denied",t];
  }
  function dfs(mask,s){
    if(mask===full)return [];
    const key=mask+":"+JSON.stringify(s);
    if(bad.has(key))return null;
    for(let i=0;i<n;i++){
      if(mask&(1<<i)|| (before[i]&mask)!==before[i])continue;
      const [result,t]=advance(s,history[i]);
      if(result!==history[i].result)continue;
      const suffix=dfs(mask|(1<<i),t);
      if(suffix!==null)return [i,...suffix];
    }
    bad.add(key);return null;
  }
  return dfs(0,{route:1,leases:[],used:[],dead:[]});
}
function testHistory(check){
 const event=(op,args,result,start,end)=>({op,args,result,start,end});
 const seq=(xs)=>xs.map(([op,args,result],i)=>event(op,args,result,i*2,i*2+1));
 const cases=[
 ["overlap-old-admit",true,[event("publish",[1,2],"ok",0,5),event("acquire",[1,10],"ok",1,4)]],
 ["ordered-stale-admit",false,seq([["publish",[1,2],"ok"],["acquire",[1,10],"ok"]])],
 ["double-publish",false,[event("publish",[1,2],"ok",0,3),event("publish",[1,2],"ok",1,2)]],
 ["derived-pin",true,seq([["acquire",[1,10],"ok"],["publish",[1,2],"ok"],["derive",[10,11],"ok"],["settle",[10],"ok"],["reclaim",[1],"denied"],["settle",[11],"ok"],["reclaim",[1],"ok"]])],
 ["premature-reclaim",false,seq([["acquire",[1,10],"ok"],["publish",[1,2],"ok"],["suspend",[10],"ok"],["reclaim",[1],"ok"]])],
 ["cancel-is-not-settlement",false,seq([["acquire",[1,10],"ok"],["publish",[1,2],"ok"],["cancel",[10],"ok"],["reclaim",[1],"ok"]])],
 ["cancelled-resume",false,seq([["acquire",[1,10],"ok"],["suspend",[10],"ok"],["cancel",[10],"ok"],["resume",[10],"ok"]])],
 ["token-reuse",false,seq([["acquire",[1,10],"ok"],["settle",[10],"ok"],["publish",[1,2],"ok"],["acquire",[2,10],"ok"]])],
 ["retired-image-resurrection",false,seq([["publish",[1,2],"ok"],["reclaim",[1],"ok"],["acquire",[1,10],"ok"]])],
 ["denied-operations-unchanged",true,seq([["acquire",[1,10],"ok"],["publish",[1,2],"ok"],["acquire",[1,11],"denied"],["reclaim",[1],"denied"],["settle",[10],"ok"],["reclaim",[1],"ok"],["acquire",[2,11],"ok"]])],
 ];
 for(const [name,expected,h] of cases)if((check(h)!==null)!==expected)throw Error(name);
 // Independent oracle for all ordered invocations and returns of three overlapping atomic operations:
 // publish, acquire old route, acquire new route. Each possible linearization point is independently enumerated.
 let schedules=0;
 const order=[["publish",[1,2]],["acquire",[1,10]],["acquire",[2,11]]];
 function enumerate(progress,trace){
   if(trace.length===9){
     let route=1,h=order.map(([op,args])=>({op,args}));
     for(let k=0;k<9;k++){let [i,phase]=trace[k],x=h[i];if(phase===0)x.start=k;else if(phase===2)x.end=k;else if(i===0){x.result="ok";route=2}else x.result=x.args[0]===route?"ok":"denied";}
     if(check(h)===null)throw Error("valid scheduled execution rejected");
     schedules++;return;
   }
   for(let i=0;i<3;i++)if(progress[i]<3){let p=progress.slice();p[i]++;enumerate(p,[...trace,[i,progress[i]]]);}
 }
 enumerate([0,0,0],[]);
 let invalid=0;for(const h of [[event("publish",[1,2],"ok",1,1)],[event("unknown",[1],"ok",0,1)],[event("acquire",[1,10],"ok",0,2),event("publish",[1,2],"ok",0,3)]]){try{check(h)}catch{invalid++;}}
 if(invalid!==3||schedules!==1680)throw Error("coverage mismatch");
 return {schedules,positive:cases.filter(x=>x[1]).length,negative:cases.filter(x=>!x[1]).length,invalid};
}
console.log(JSON.stringify(testHistory(checkHistory)));
export {checkHistory};
