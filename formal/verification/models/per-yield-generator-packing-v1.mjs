// MODEL_ONLY: sequential 4-local snapshots with explicit definition masks; no emitted-code or runtime-handle refinement.
function suite(){
 const slots=m=>[0,1,2,3].filter(i=>m&(1<<i));
 let cases=0,valid=0,invalid=0,staleTail=0;const caught=new Set();
 for(let a=0;a<16;a++)for(let b=0;b<16;b++)for(let d=0;d<16;d++){
  const A=slots(a),B=slots(b),cap=Math.max(A.length,B.length),original=[11,22,33,44];
  const frame=Array(cap).fill(0);for(let i=0;i<A.length;i++)frame[i]=original[A[i]];
  // Only restored values and new definitions can enter the next snapshot.
  const available=a|d;cases++;
  if(b&~available){invalid++;continue;}
  valid++;
  const state=Array(4).fill(0),baseline=original.slice();
  for(let i=0;i<A.length;i++)state[A[i]]=frame[i];
  for(let i=0;i<4;i++)if(d&(1<<i))state[i]=baseline[i]=100+i;
  const previous=frame.slice();
  for(let k=0;k<cap;k++)frame[k]=k<B.length?state[B[k]]:0;
  const expected=B.map(i=>baseline[i]);
  if(frame.slice(0,B.length).join(",")!==expected.join(",")||frame.slice(B.length).some(Boolean))throw Error("snapshot mismatch");
  if(previous.slice(B.length).some(Boolean)){staleTail++;caught.add("omit_tail_scrub");}
  const reversed=Array(4).fill(0),withoutDefs=Array(4).fill(0);
  for(let k=0;k<A.length;k++){reversed[A[k]]=previous[A.length-1-k];withoutDefs[A[k]]=previous[k];}
  for(let i=0;i<4;i++)if(d&(1<<i))reversed[i]=baseline[i];
  if(B.map(i=>reversed[i]).join(",")!==expected.join(","))caught.add("reverse_restore_mapping");
  if(B.map(i=>withoutDefs[i]).join(",")!==expected.join(","))caught.add("ignore_redefinition");
 }
 if(caught.size!==3||!invalid)throw Error("missing counterexample");
 return {cases,valid,invalid,staleTail,negative_controls:[...caught].sort()};
}
console.log(JSON.stringify(suite()));
