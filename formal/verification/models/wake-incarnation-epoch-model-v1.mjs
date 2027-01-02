// MODEL_ONLY: two non-reusable incarnations, four epoch values, atomic turns.
// A closed frame denies logical wake admission; this does not prove physical disposal.
// Inputs include all finite receipt tuples, including never-issued receipts.
function verify(mode="good"){
 const cap=3,maxGen=2,bit=(g,e)=>1<<((g-1)*(cap+1)+e);
 const start={g:0,e:0,p:0,used:0,minted:0};
 const key=JSON.stringify,q=[start],seen=new Set([key(start)]);
 const events=[["open"],["close"],...Array.from({length:maxGen},(_,g)=>Array.from({length:cap+1},(_,e)=>[["wake",g+1,e,1],["wake",g+1,e,2]])).flat(2)];
 let transitions=0,denials=0;
 function step(s,ev){
  let [op,g,e,next]=ev,t={...s};
  if(op==="open"){
   if(s.p!==0||s.g===maxGen&&mode!=="reuse-generation")return null;
   t.g=s.g===maxGen?1:s.g+1;t.e=0;t.p=1;
   if(t.minted&bit(t.g,0))return {bad:"reissued incarnation"};
   t.minted|=bit(t.g,0);return t;
  }
  if(op==="close"){if(s.p===0)return null;t.p=0;return t;}
  if((s.p!==1&&!(mode==="resume-closed"&&s.p===0&&s.g>0))||
     (g!==s.g&&mode!=="ignore-generation")||
     (e!==s.e&&mode!=="ignore-epoch")||
     (s.e===cap&&mode!=="wrap-epoch"))return null;
  if(s.p!==1||g!==s.g||e!==s.e||s.e===cap)return {bad:"invalid wake admitted"};
  const b=bit(g,e);
  if((s.used&b)||!(s.minted&b))return {bad:"duplicate or unissued wake"};
  t.used|=b;t.e=(s.e+1)%(cap+1);t.p=next;
  if(next===1){let b=bit(t.g,t.e);if(t.minted&b)return {bad:"reissued wake"};t.minted|=b;}
  return t;
 }
 for(let i=0;i<q.length;i++)for(const ev of events){
  let s=q[i],t=step(s,ev);
  if(!t){denials++;continue;}
  transitions++;
  if(t.bad)return {mode,bad:t.bad,state:s,event:ev};
  if((t.used&~t.minted)!==0||t.g<0||t.g>maxGen||t.e<0||t.e>cap||t.g<s.g)return {mode,bad:"state invariant",state:s,event:ev};
  let k=key(t);if(!seen.has(k)){seen.add(k);q.push(t)}
 }
 return {mode,states:q.length,transitions,denials};
}
const result=["good","reuse-generation","ignore-generation","ignore-epoch","wrap-epoch","resume-closed"].map(verify);
console.log(JSON.stringify(result,null,2));
if(result[0].states!==113||result[0].transitions!==112||result[0].denials!==1922||result.slice(1).some(x=>!x.bad))throw Error("model regression");
