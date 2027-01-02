// MODEL_ONLY: exhaustive five-extent greedy compaction equivalence and deterministic mixed-operation cached-census trace. No actual Rust execution or unbounded theorem.
function suite(){
 const sizes=[56,64,72,112,184];
 let layouts=0,merged=0,reads=0;
 const copy=x=>x.map(e=>({...e}));
 const can=(a,b)=>!a.live&&!b.live&&a.at+a.n===b.at&&a.n+b.n<=184;
 const slow=xs=>{let a=copy(xs);for(let i=0;i+1<a.length;){if(can(a[i],a[i+1])){a[i].n+=a[i+1].n;a[i].gen=0;a.splice(i+1,1);}else i++;}return a;};
 const fast=xs=>{let a=copy(xs),w=0;for(let r=0;r<a.length;r++){const n={...a[r]};if(w&&can(a[w-1],n)){a[w-1].n+=n.n;a[w-1].gen=0;}else a[w++]=n;}a.length=w;return a;};
 for(let code=0;code<3125;code++)for(let mask=0;mask<32;mask++){
  let n=code,at=8;const a=[];
  for(let i=0;i<5;i++){const s=sizes[n%5];n=Math.floor(n/5);a.push({at,n:s,live:!!(mask&(1<<i)),gen:i+1});at+=s;}
  const b=fast(a),c=slow(a);
  if(JSON.stringify(b)!==JSON.stringify(c))throw Error("compaction mismatch");
  merged+=a.length-b.length;reads+=a.length;layouts++;
 }
 let seed=123456789,tail=8,request=0,live=0,alloc=0,close=0,trim=0,coalesce=0,denied=0,checks=0;
 let a=[],generation=0,receipts=Array(16).fill(null);
 for(let step=0;step<262144;step++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const i=(seed>>>16)&15,op=(seed>>>24)&7;
  if(op<=3&&!receipts[i]){
   const n=56+8*((seed>>>8)%17);
   let k=-1;for(let j=0;j<a.length;j++)if(!a[j].live&&a[j].n>=n&&(k<0||a[j].n<a[k].n))k=j;
   if(k<0&&tail+n<=2952&&a.length<32){k=a.length;a.push({at:tail,n,live:false,gen:0,req:0});tail+=n;}
   if(k>=0){let e=a[k];const rest=e.n-n;if(rest>=56&&a.length<32){a.splice(k+1,0,{at:e.at+n,n:rest,live:false,gen:0,req:0});e.n=n;}e.live=true;e.req=n;e.gen=++generation;request+=n;live+=e.n;receipts[i]={at:e.at,gen:e.gen};alloc++;}
   else denied++;
  }else if(op>=4&&op<=5&&receipts[i]){
   const r=receipts[i],e=a.find(x=>x.at===r.at&&x.gen===r.gen&&x.live);if(!e)throw Error("receipt");
   request-=e.req;live-=e.n;e.live=false;e.req=0;receipts[i]=null;close++;
  }else if(op===6){const c=slow(a),b=fast(a);if(JSON.stringify(b)!==JSON.stringify(c))throw Error("trace compaction");a=b;coalesce++;}
  else if(op===7){while(a.length&&!a[a.length-1].live){tail=a.pop().at;}trim++;}
  let at=8,expectedRequest=0,expectedLive=0;
  for(const e of a){if(e.at!==at||e.n<56||e.n>184||e.n%8)throw Error("partition");at+=e.n;if(e.live){expectedRequest+=e.req;expectedLive+=e.n;if(e.req>e.n||!e.gen)throw Error("live");}else if(e.req)throw Error("free request");}
  if(at!==tail||expectedRequest!==request||expectedLive!==live||request>live||live>tail-8)throw Error("cached census");
  checks++;
 }
 if(!alloc||!close||!coalesce||!trim||!denied)throw Error("vacuous trace");
 return {layouts,merged,reads,trace:{checks,alloc,close,trim,coalesce,denied}};
}
console.log(JSON.stringify(suite()));
