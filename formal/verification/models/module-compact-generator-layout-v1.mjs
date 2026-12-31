// MODEL_ONLY: dense union layout and module class reuse; no actual Wasm emitter, allocator, authentication or compiler refinement.
function suite(){
 let masks=0,offsets=0,reuse=0,checks=0;
 for(let m=0;m<65536;m++){
  const slots=[];for(let i=0;i<16;i++)if(m&(1<<i))slots.push(i);
  const size=56+8*slots.length;
  if(size<56||size>184||size%8)throw Error("size");
  for(let i=0;i<16;i++){
   const k=slots.indexOf(i);
   const lower=m&((1<<i)-1);let rank=0;for(let j=0;j<16;j++)rank+=(lower>>j)&1;
   if(m&(1<<i)){if(k!==rank||56+8*k+8>size)throw Error("offset");offsets++;}
   else if(k!==-1)throw Error("unretained slot");
  }
  masks++;
 }
 for(let a=0;a<256;a++)for(let b=0;b<256;b++){
  const map=m=>Array.from({length:8},(_,i)=>i).filter(i=>m&(1<<i));
  const A=map(a),B=map(b),capacity=Math.max(A.length,B.length),frame=new Array(capacity).fill(0);
  let generation=1;
  for(let j=0;j<A.length;j++)frame[j]=A[j]+1;
  frame.fill(0);generation++;
  if(generation!==2||frame.some(Boolean))throw Error("reuse scrub");
  for(let j=0;j<B.length;j++)frame[j]=B[j]+100;
  for(let j=0;j<B.length;j++){if(frame[j]!==B[j]+100)throw Error("reload");checks++;}
  if(frame.slice(B.length).some(Boolean))throw Error("unused tail");
  reuse++;
 }
 return {masks,offsets,reuse,checks};
}
console.log(JSON.stringify(suite()));
