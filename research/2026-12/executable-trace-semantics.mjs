// Research prototype; NOT normative or guest evidence.
// SpecTec (PLDI 2024), https://doi.org/10.1145/3656440
// Existing Verified Core scalar and actor work (atto-source.java#1943, atto-source.rs#517). This is a small independent trace-composition oracle, not replacement grammar or compiler.
// Run: node research/2026-12/executable-trace-semantics.mjs
function test(){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 function step(state,event){
  if(state.halted)return state;
  switch(event.kind){
   case "emit":return {...state,trace:[...state.trace,event.value]};
   case "stop":return {...state,halted:true,outcome:"stop"};
   case "value":return {...state,value:event.value};
   default:throw Error("unknown event");
  }
 }
 const start={halted:false,trace:[],value:null,outcome:null};
 const run=(s,events)=>events.reduce(step,s);
 const events=[{kind:"emit",value:0},{kind:"value",value:1},{kind:"stop"}];
 const words=[[]];for(let d=0;d<4;d++){for(const w of words.filter(w=>w.length===d))for(const e of events)words.push([...w,e])}
 let count=0;
 for(const w of words)for(let k=0;k<=w.length;k++){assert(JSON.stringify(run(start,w))===JSON.stringify(run(run(start,w.slice(0,k)),w.slice(k))),"composition");count++}
 assert(run(start,[events[2],events[0]]).trace.length===0,"stop absorbs");
 let rejected=false;try{run(start,[{kind:"unknown"}])}catch{rejected=true}assert(rejected,"unknown rejection");
 return {cases:count,scope:"finite abstract event sequences; no .atto parser or guest"};
}
console.log(JSON.stringify(test()));
