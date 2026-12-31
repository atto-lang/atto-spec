// MODEL_ONLY: sequentially consistent single-slot cancel-pending protocol. Two owners, three generations. Not C11 axiomatic or source refinement evidence.
const explore = function explore(mut="none"){
const start=[0,"empty",0,-1,-1,0,0,0,0,0,0],actions=[["close",-1,0],["retire",-1,0]];
for(const op of ["reserve","write","publish","ack","claim","finish"])for(let o=0;o<2;o++)for(let h=1;h<=3;h++)actions.push([op,o,h]);
function step(s,a){
 const [c,p,g,w,r,b,v,n,d,k,z]=s,[op,o,h]=a;
 if(z)return null;
 if(op==="reserve"){
  if(c||p!=="empty"||(g===3&&mut!=="wrap")||h!==(g<3?g+1:1))return null;
  return [c,"writing",h,o,-1,0,0,n+1,d,k,z];
 }
 if(op==="write"){if(!["writing","revoked"].includes(p)||o!==w||h!==g)return null;return [c,p,g,w,r,1,g,n,d,k,z];}
 if(op==="publish"){if(p!=="writing"||o!==w||(h!==g&&mut!=="stale")||(!b&&mut!=="unwritten"))return null;return [c,"ready",g,-1,-1,b,v,n,d,k,z];}
 if(op==="ack"){if(p!=="revoked"||o!==w||h!==g)return null;return [c,"empty",g,-1,-1,0,0,n,d,k+1,z];}
 if(op==="claim"){if(p!=="ready"||h!==g)return null;return [c,"reading",g,-1,o,b,v,n,d,k,z];}
 if(op==="finish"){if(p!=="reading"||o!==r||h!==g)return null;return [c,"empty",g,-1,-1,0,0,n,d+1,k,z];}
 if(op==="close"){
  if(c)return null;
  if(p==="writing")return mut==="drop-writer"?[1,"empty",g,w,-1,0,0,n,d,k+1,z]:[1,"revoked",g,w,-1,b,v,n,d,k,z];
  if(p==="ready")return [1,"empty",g,-1,-1,0,0,n,d,k+1,z];
  if(p==="reading"&&mut==="drop-reader")return [1,"empty",g,-1,r,0,0,n,d,k+1,z];
  return [1,...s.slice(1)];
 }
 if(op==="retire"){if(!c||(p!=="empty"&&mut!=="early-retire"))return null;return [c,p,g,w,r,b,v,n,d,k,1];}
 throw Error(op);
}
function check(s,a,t){
 const [c,p,g,w,r,b,v,n,d,k,z]=t;
 if(a[0]==="reserve"&&g<=s[2])return "nonwrapping generation";
 if(a[0]==="publish"&&a[2]!==s[2])return "stale publication";
 if(["ready","reading"].includes(p)&&(!b||v!==g))return "publication before current payload";
 if((w!==-1)!==["writing","revoked"].includes(p))return "writer ownership";
 if((r!==-1)!==(p==="reading"))return "reader ownership";
 if(n!==d+k+Number(p!=="empty"))return "settlement conservation";
 if(z&&(!c||p!=="empty"||w!==-1||r!==-1))return "retirement quiescence";
 return null;
}
const seen=new Set([JSON.stringify(start)]),q=[{s:start,trace:[]}];let edges=0,enabled=0,revoked=0,retired=0;
for(let j=0;j<q.length;j++){const {s,trace}=q[j];revoked+=Number(s[1]==="revoked");retired+=s[10];for(const a of actions){edges++;const t=step(s,a);if(!t)continue;enabled++;const bad=check(s,a,t);if(bad)return {violation:bad,trace:[...trace,a],states:seen.size,edges};const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push({s:t,trace:[...trace,a]});}}}
return {states:seen.size,edges,enabled,denied:edges-enabled,revoked,retired};
};
const modes=["wrap","stale","unwritten","drop-writer","drop-reader","early-retire"];
const baseline=explore(),mutants=modes.map(m=>({m,...explore(m)}));
if(baseline.states!==57||baseline.edges!==2166||baseline.enabled!==98||mutants.some(m=>!m.violation))throw Error(JSON.stringify({baseline,mutants}));
console.log(JSON.stringify({baseline,mutants}));
