// MODEL_ONLY: three actors, two groups, bounded bytes, one outstanding allocation per actor, atomic transitions; cancellation is an abstract extension, not Rust refinement.
function suite(){
 const groups=[0,0,1],cap=[2,2,2],gc=[3,2],pc=4;
 const ops=[];for(let i=0;i<3;i++){for(let n=1;n<=2;n++)ops.push(["reserve",i,n]);for(const k of ["commit","fail","cancel","late","free"])ops.push([k,i,0]);}
 function run(mut=""){
  const initial={a:[[0,0],[0,0],[0,0]],g:[0,0],p:0}; // 0 empty,1 pending,2 live,3 cancelled pending,4 retiring
  const key=JSON.stringify,q=[initial],seen=new Set([key(initial)]);let transitions=0,accepted=0,denied=0;
  for(let j=0;j<q.length;j++)for(const [op,i,n] of ops){
   const s=q[j],t={a:s.a.map(x=>x.slice()),g:s.g.slice(),p:s.p},[phase,bytes]=s.a[i],g=groups[i];let ok=false;
   const delta=x=>{t.g[g]+=x;t.p+=x;};
   if(op==="reserve"&&phase===0&&n<=cap[i]&&s.g[g]+n<=gc[g]&&s.p+n<=pc){t.a[i]=[1,n];if(mut!=="uncharged-pending")delta(n);ok=true;}
   if(op==="commit"&&phase===1){t.a[i]=[2,bytes];if(mut==="double-credit")delta(bytes);ok=true;}
   if(op==="fail"&&(phase===1||phase===3)){t.a[i]=[0,0];if(mut!=="lost-refund")delta(-bytes);ok=true;}
   if(op==="cancel"&&(phase===1||phase===2)){t.a[i]=[phase===1?3:4,bytes];if(mut==="early-refund")delta(-bytes);ok=true;}
   if(op==="late"&&phase===3){t.a[i]=[mut==="late-publish"?2:4,bytes];ok=true;}
   if(op==="free"&&phase===4){t.a[i]=[0,0];delta(-bytes);ok=true;}
   transitions++;ok?accepted++:denied++;
   const sums=[0,0];t.a.forEach((x,i)=>sums[groups[i]]+=x[1]);
   const bad=sums.some((x,i)=>x!==t.g[i]||x>gc[i])||t.p!==sums[0]+sums[1]||t.p>pc?"charge invariant":ok&&op==="late"&&t.a[i][0]!==4?"late publication":!ok&&key(s)!==key(t)?"denial mutation":null;
   if(bad)return {bad,op:[op,i,n],transitions};
   const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
  }
  return {states:seen.size,transitions,accepted,denied};
 }
 const baseline=run(),mutations=["uncharged-pending","double-credit","lost-refund","early-refund","late-publish"].map(m=>({m,...run(m)}));if(baseline.bad||mutations.some(x=>!x.bad))throw Error("verification failed");return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
