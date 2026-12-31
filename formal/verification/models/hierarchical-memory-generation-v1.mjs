// MODEL_ONLY: three actors, two supervisors, three allocation slots, two non-reusable generations. Atomic transitions, one-unit allocations, fail closed on exhaustion. No implementation or liveness claim.
function suite(){
 const S=3, A=3, maxGen=2, cap=[2,2,2], group=[0,0,1], gc=[2,2], pc=3;
 const ops=[];for(let i=0;i<S;i++){for(let a=0;a<A;a++){ops.push(["alloc",i,a,0]);for(let g=1;g<=maxGen;g++){ops.push(["free",i,a,g]);for(let b=0;b<A;b++)if(a!==b)ops.push(["move"+b,i,a,g]);}}}
 function explore(mut=""){
 const initial={slot:Array.from({length:S},()=>[0,-1]),charge:[0,0,0],groups:[0,0],total:0};
 const key=s=>JSON.stringify(s),q=[initial],seen=new Set([key(initial)]);let edges=0,admit=0,deny=0,stale=0;
 for(let j=0;j<q.length;j++)for(const [op,i,a,g] of ops){
 const s=q[j], [gen,owner]=s.slot[i],t={slot:s.slot.map(v=>v.slice()),charge:s.charge.slice(),groups:s.groups.slice(),total:s.total};let ok=false;
 const room=(a,src=-1)=>s.charge[a]<cap[a]&&(mut==="skip-group"||group[a]===group[src]||s.groups[group[a]]<gc[group[a]])&&(src>=0||s.total<pc);
 const change=(a,d)=>{t.charge[a]+=d;t.groups[group[a]]+=d;t.total+=d};
 if(op==="alloc"&&owner<0&&(gen<maxGen||mut==="wrap")&&room(a)){t.slot[i]=[gen===maxGen?1:gen+1,a];change(a,1);ok=true}
 if(op!=="alloc"&&owner===a&&(g===gen||mut==="ignore-gen")){
 if(op==="free"){t.slot[i]=[gen,-1];change(a,-1);ok=true}
 else {const b=Number(op.slice(4));if(room(b,a)){t.slot[i]=[gen,b];change(a,-1);if(mut!=="skip-transfer")change(b,1);ok=true}}
 }
 if(op!=="alloc"&&owner===a&&g!==gen)stale++;
 edges++;ok?admit++:deny++;
 const actual=[0,0,0];for(const [,o] of t.slot)if(o>=0)actual[o]++;
 const bad=(!ok&&key(s)!==key(t))?"denial stutter":ok&&op!=="alloc"&&g!==gen?"stale generation":t.slot[i][0]<gen?"generation wrap":actual.some((x,a)=>x!==t.charge[a])||t.groups[0]!==actual[0]+actual[1]||t.groups[1]!==actual[2]||t.total!==actual.reduce((a,b)=>a+b,0)?"conservation":actual.some((x,a)=>x>cap[a])||t.groups.some((x,g)=>x>gc[g])||t.total>pc?"budget":null;
 if(bad)return {bad,op:[op,i,a,g],states:seen.size,edges};
 const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t)}
 }
 return {states:seen.size,edges,admit,deny,stale};
 }
 const baseline=explore();if(baseline.bad||!baseline.stale)throw Error(JSON.stringify(baseline));const mutations=["skip-group","wrap","ignore-gen","skip-transfer"].map(m=>({m,...explore(m)}));if(mutations.some(m=>!m.bad))throw Error("mutation survived");return {baseline,mutations};
}
console.log(JSON.stringify(suite()));
