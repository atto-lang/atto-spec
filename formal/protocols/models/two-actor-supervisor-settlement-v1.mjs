// Two serial actors, one worker, one admitted ticket per generation, two generations,
// two suspension epochs, abstract supervisor publication and delivery. Restart after
// notice delivery is a proposed model assumption, not a normative requirement.
// No real memory, I/O, fairness, transport, or implementation refinement claim.
import assert from 'node:assert/strict';
function check(mutant="none") {
 const init=()=>({g:0,p:"U",e:0,closed:false,release:0,notice:0,old:0});
 const first=[init(),init()], q=[first], seen=new Set([JSON.stringify(first)]), bad=new Set();let edges=0,rejected=0,stale=0,cross=0,sinks=0,control=0;
 const active=p=>["R","S","W"].includes(p), settled=p=>["D","X"].includes(p);
 for(let i=0;i<q.length;i++){
  const s=q[i], running=s.filter(a=>a.p==="R").length, next=[];
  const add=(j,op,change)=>{const n=JSON.parse(JSON.stringify(s));change(n[j]);next.push({j,op,n});};
  if(running>1)bad.add("worker-bound");
  for(let j=0;j<2;j++){
   const a=s[j];
   if(a.release!==Number(settled(a.p)))bad.add("release-once");
   if(a.notice>0&&(!a.closed||!(settled(a.p)||a.p==="U")))bad.add("early-control");
   if(a.notice>2)bad.add("duplicate-control");
   if(a.p==="U"&&!a.closed)add(j,"admit",b=>{b.p="Q";});
   if(!a.closed)add(j,"close",b=>{b.closed=true;});
   if(a.p==="Q"&&running===0){add(j,"start",b=>{b.p="R";});if(s[1-j].p==="S")cross++;}
   if(a.p==="R"&&a.e<2)add(j,"suspend",b=>{b.p="S";b.e++;});
   if(a.p==="R")add(j,"finish",b=>{b.p="D";b.release++;});
   if(["Q","S","W"].includes(a.p))add(j,"cancel",b=>{b.p="X";b.release++;});
   for(let g=0;g<=a.g;g++)for(let e=1;e<=(g===a.g?a.e:a.old);e++)for(const op of ["ready","resume"]){
    const phase=op==="ready"?"S":"W", free=op==="ready"||running===0;
    const exact=g===a.g&&e===a.e&&a.p===phase&&free;
    const allow=(g===a.g||mutant==="ignore-generation")&&e===a.e&&a.p===phase&&free;
    if(allow!==exact)bad.add("stale-generation");
    if(allow)add(j,op,b=>{b.p=op==="ready"?"W":"R";});else{rejected++;if(g!==a.g)stale++;}
   }
   if(a.closed&&a.notice===0&&(settled(a.p)||a.p==="U"||mutant==="early-control"))add(j,"publish",b=>{b.notice=1;});
   if(a.notice===1||mutant==="duplicate-control"&&a.notice===2){add(j,"deliver",b=>{b.notice++;});control++;}
   if(a.g===0&&a.notice===2)add(j,"restart",b=>{const old=b.e;Object.assign(b,init(),{g:1,old});});
  }
  if(next.length===0){sinks++;if(s.some(a=>a.g!==1||a.notice!==2||active(a.p)||a.p==="Q"))bad.add("unsettled");}
  for(const {j,op,n} of next){edges++;if(op!=="restart"&&s[j].notice===2&&n[j].notice!==2)bad.add("duplicate-control");const key=JSON.stringify(n);if(!seen.has(key)){seen.add(key);q.push(n);}}
 }
 return {mutant,states:seen.size,edges,rejected,stale,cross,sinks,control,violations:[...bad].sort()};
}
const good=check();assert.deepEqual(good.violations,[]);assert.ok(good.cross>0&&good.stale>0&&good.control>0&&good.sinks>0);console.log(JSON.stringify(good));
for(const [m,v] of [['ignore-generation','stale-generation'],['early-control','early-control'],['duplicate-control','duplicate-control']]){const r=check(m);assert.ok(r.violations.includes(v),m);console.log(JSON.stringify(r));}
