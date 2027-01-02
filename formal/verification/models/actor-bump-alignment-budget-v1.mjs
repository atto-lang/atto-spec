// MODEL_ONLY: finite cursor arithmetic, not a physical allocator or concurrency proof.
// Capacity 0..31, valid initial cursor, positive payload and power-of-two alignment.
// Alignment padding is charged to the arena; failed requests do not advance the cursor.
function runModel(){
 const alignments=[0,1,2,3,4,8,16,32,64],max=31;
 function candidate(cap,cursor,n,a,mut=""){
   const deny=()=>({ok:false,cursor:mut==="deny-write"?Math.min(cap,cursor+1):cursor});
   if(n<=0||a<=0||a>32||(a&(a-1))!==0)return deny();
   const pad=(a-(cursor%a))%a;
   if(mut==="wrap"){const start=(cursor+pad)&max;const end=(start+n)&max;return end<=cap?{ok:true,start,cursor:end}:deny();}
   if(pad>cap-cursor||n>cap-cursor-pad)return deny();
   const start=cursor+pad;
   return {ok:true,start,cursor:mut==="omit-padding"?cursor+n:start+n};
 }
 function oracle(cap,cursor,n,a){
   if(n<=0||![1,2,4,8,16,32].includes(a))return {ok:false,cursor};
   for(let start=cursor;start<=cap;start++)if(start%a===0&&start+n<=cap)return {ok:true,start,cursor:start+n};
   return {ok:false,cursor};
 }
 let cases=0,accepted=0,denied=0;const witnesses={};
 for(let cap=0;cap<=max;cap++)for(let cursor=0;cursor<=cap;cursor++)for(let n=0;n<=max+1;n++)for(const a of alignments){
   const expected=oracle(cap,cursor,n,a),got=candidate(cap,cursor,n,a);
   function eq(x,y){return x.ok===y.ok&&x.cursor===y.cursor&&x.start===y.start;}
   if(!eq(got,expected))throw Error("oracle disagreement");
   if(got.ok){if(got.start<cursor||got.start%a!==0||got.cursor!==got.start+n||got.cursor>cap)throw Error("invariant");accepted++;}
   else{if(got.cursor!==cursor)throw Error("denial changed cursor");denied++;}
   cases++;
   for(const m of ["omit-padding","wrap","deny-write"])if(!witnesses[m]&&!eq(candidate(cap,cursor,n,a,m),expected))witnesses[m]={cap,cursor,n,a};
 }
 if(Object.keys(witnesses).length!==3)throw Error("mutation survived");
 return {cases,accepted,denied,witnesses};
}
console.log(JSON.stringify(runModel()));
