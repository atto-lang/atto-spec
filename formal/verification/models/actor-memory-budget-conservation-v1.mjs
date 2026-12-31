// MODEL_ONLY: two actors, four one-unit slots; atomic transitions; no fairness, generation reuse, physical RSS or implementation refinement claim.
// Run: node models/actor-memory-budget-conservation-v1.mjs
function suite(){
 const actions=[];for(let i=0;i<4;i++)for(const k of ["alloc0","alloc1","free","send","receive","cancel"])actions.push([k,i]);actions.push(["retire",0],["retire",1]);
 const owner=x=>x===1||x===3?0:x===2||x===4?1:-1;
 const target=x=>x===3?1:x===4?0:-1;
 const key=s=>JSON.stringify(s);
 function explore(mut=""){
 const initial={slots:[0,0,0,0],bytes:[0,0],retired:[false,false]};
 const seen=new Set([key(initial)]), q=[initial];let edges=0,accepted=0,denied=0;
 for(let j=0;j<q.length;j++)for(const [k,i] of actions){
 const s=q[j],t={slots:s.slots.slice(),bytes:s.bytes.slice(),retired:s.retired.slice()};let ok=false;const x=s.slots[i],o=owner(x),d=target(x);
 const room=a=>mut==="ignore-cap"||s.bytes[a]<2;
 if(k.startsWith("alloc")){const a=Number(k[5]);if(!x&&!s.retired[a]&&room(a)&&(mut==="ignore-cap"||s.bytes[0]+s.bytes[1]<3)){t.slots[i]=a+1;t.bytes[a]++;ok=true}}
 if(k==="free"&&(x===1||x===2)){t.slots[i]=0;if(mut!=="omit-free-debit")t.bytes[o]--;ok=true}
 if(k==="send"&&(x===1||x===2)&&!s.retired[1-o]){t.slots[i]=o+3;ok=true}
 if(k==="receive"&&d>=0&&!s.retired[d]&&room(d)){t.slots[i]=d+1;t.bytes[o]--;if(mut!=="omit-transfer-credit")t.bytes[d]++;ok=true}
 if(k==="cancel"&&d>=0){t.slots[i]=0;t.bytes[o]--;ok=true}
 if(k==="retire"&&!s.retired[i]&&(mut==="premature-retire"||!s.slots.some(v=>owner(v)===i||target(v)===i))){t.retired[i]=true;ok=true}
 if(!ok&&mut==="denial-write")t.bytes[0]++;
 edges++;if(ok)accepted++;else denied++;
 const actual=[0,0];for(const v of t.slots)if(v)actual[owner(v)]++;
 const bad=(!ok&&key(t)!==key(s))?"denial stutter":actual.some((v,a)=>v!==t.bytes[a])?"conservation":t.bytes.some(v=>v<0||v>2)||t.bytes[0]+t.bytes[1]>3?"budget":t.slots.some(v=>v&&(t.retired[owner(v)]||(target(v)>=0&&t.retired[target(v)])))?"retired endpoint":null;
 if(bad)return {bad,action:[k,i],state:s,next:t,states:seen.size,edges};
 const h=key(t);if(!seen.has(h)){seen.add(h);q.push(t)}
 }
 return {states:seen.size,edges,accepted,denied};
 }
 const baseline=explore();if(baseline.bad||!baseline.accepted||!baseline.denied)throw Error(JSON.stringify(baseline));
 const mutations=["ignore-cap","omit-free-debit","omit-transfer-credit","premature-retire","denial-write"].map(m=>({m,...explore(m)}));if(mutations.some(m=>!m.bad))throw Error("mutation survived");
 return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
