// Restricted host model: signed i64 intervals, absent and explicit None.
function verifyIntervalCompatibility() {
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 // Each field is independent: absence, explicit None, or a closed i64 interval.
 // No coercion, defaults, cross-field predicates, or open record tail.
 const MIN=-(1n<<63n),MAX=(1n<<63n)-1n;
 const absent=Symbol("absent"),none=Symbol("none");
 const valid=s=>typeof s.absent==="boolean"&&typeof s.none==="boolean"&&
   (s.interval===null||(Array.isArray(s.interval)&&s.interval.length===2&&s.interval.every(v=>typeof v==="bigint"&&v>=MIN&&v<=MAX)&&s.interval[0]<=s.interval[1]))&&
   (s.absent||s.none||s.interval!==null);
 function allows(s,v){
   if(v===absent)return s.absent;
   if(v===none)return s.none;
   return typeof v==="bigint"&&s.interval!==null&&s.interval[0]<=v&&v<=s.interval[1];
 }
 function compare(w,r){
   if(!valid(w)||!valid(r))return {status:"error"};
   if(w.absent&&!r.absent)return {status:"disproven",witness:absent};
   if(w.none&&!r.none)return {status:"disproven",witness:none};
   if(w.interval!==null){
     if(r.interval===null||w.interval[0]<r.interval[0])return {status:"disproven",witness:w.interval[0]};
     if(w.interval[1]>r.interval[1])return {status:"disproven",witness:w.interval[1]};
   }
   return {status:"proven"};
 }
 const values=[absent,none,-2n,-1n,0n,1n,2n];
 const intervals=[null];for(let i=-2n;i<=2n;i++)for(let j=i;j<=2n;j++)intervals.push([i,j]);
 const schemas=[];for(const a of [false,true])for(const n of [false,true])for(const interval of intervals){const s={absent:a,none:n,interval};if(valid(s))schemas.push(s);}
 let pairs=0,witnesses=0;
 for(const w of schemas)for(const r of schemas){
   const out=compare(w,r),expected=values.every(v=>!allows(w,v)||allows(r,v));
   assert((out.status==="proven")===expected,"finite oracle mismatch");
   if(!expected){assert(allows(w,out.witness)&&!allows(r,out.witness),"invalid witness");witnesses++;}
   pairs++;
 }
 const a={absent:false,none:false,interval:[MIN,MAX]};
 const b={absent:false,none:false,interval:[MIN+1n,MAX-1n]};
 assert(compare(a,b).witness===MIN,"lower boundary");
 assert(compare(b,a).status==="proven","narrow writer");
 assert(compare(a,{...a,interval:[MIN,MAX-1n]}).witness===MAX,"upper boundary");
 assert(compare(a,{...a,interval:[MIN-1n,MAX]}).status==="error","out of range");
 assert(compare(a,{...a,interval:[1n,0n]}).status==="error","empty interval");
 assert(compare(a,{absent:false,none:false,interval:null}).status==="error","empty domain");
 return {schemas:schemas.length,pairs,witnesses,boundaryControls:6};
}
console.log(JSON.stringify(verifyIntervalCompatibility()));
