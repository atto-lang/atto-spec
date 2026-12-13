// Restricted host-only static-plan versus descriptor-walker differential model.
function run() {
 const assert=(v,m)=>{if(!v)throw Error(m)};
 // Restricted data-only reference: schemas are immutable trees of scalar/record nodes,
 // values are tagged scalar tuples or entry arrays. No guest parsing or nominal construction.
 const scalar=k=>Object.freeze({kind:k});
 const record=fields=>Object.freeze({kind:"record",fields:Object.freeze(fields.map(([key,required,child])=>Object.freeze({key,required,child})).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0))});
 const I=scalar("int"),S=scalar("string"),N=scalar("none");
 const leaf=record([["x",true,I],["y",false,N]]);
 const schema=record([["a",true,S],["b",false,leaf]]);
 const value=(kind,v)=>({kind,v});
 const rec=entries=>value("record",entries);
 const absent=Symbol();
 // Input is a normalized finite tree with distinct exact string keys. Duplicate
 // admission is separately modeled below; no getters, host objects, or cyclic graphs.
 const compareKey=(a,b)=>a<b?-1:a>b?1:0; // ASCII fixture subset only.
 function engine(s,specialized){
   const sorted=(v)=>v.v.slice().sort((a,b)=>compareKey(a[0],b[0]));
   const walker=(node,v,path,state,visit)=>{
     state.charge();
     if(node.kind!==v.kind){state.emit("type_mismatch",path);return;}
     if(node.kind!=="record")return;
     const entries=sorted(v);
     // Merge-join over canonical keys.
     let i=0,j=0;
     while(i<node.fields.length||j<entries.length){
       state.charge();
       const f=node.fields[i],e=entries[j];
       if(!e||(f&&compareKey(f.key,e[0])<0)){
         state.emit(f.required?"missing_required":"absent_optional",[...path,f.key]);i++;
       }else if(!f||compareKey(f.key,e[0])>0){
         state.emit("extra",[...path,e[0]]);j++;
       }else{
         visit(f.child,e[1],[...path,f.key],state);i++;j++;
       }
     }
   };
   // Specialized closures contain only pre-bound child operations; host model of
   // static lowering, not runtime generated code or a real AOT compiler.
   function specialize(node){
     if(node.kind!=="record")return (v,path,state)=>{state.charge();if(v.kind!==node.kind)state.emit("type_mismatch",path)};
     const fields=node.fields.map(f=>({...f,visit:specialize(f.child)}));
     return (v,path,state)=>{
       state.charge();
       if(v.kind!=="record"){state.emit("type_mismatch",path);return;}
       const entries=sorted(v);
       let i=0,j=0;
       while(i<fields.length||j<entries.length){
         state.charge();const f=fields[i],e=entries[j];
         if(!e||(f&&compareKey(f.key,e[0])<0)){state.emit(f.required?"missing_required":"absent_optional",[...path,f.key]);i++;}
         else if(!f||compareKey(f.key,e[0])>0){state.emit("extra",[...path,e[0]]);j++;}
         else{f.visit(e[1],[...path,f.key],state);i++;j++;}
       }
     };
   }
   const walk=(n,v,p,st)=>walker(n,v,p,st,walk);
   const entry=specialized?specialize(s):(v,p,st)=>walk(s,v,p,st);
   return (v,exact,work,capacity)=>{
     const issues=[];const state={charge(){if(work--===0)throw "work_limit";},emit(kind,path){if(issues.length===capacity)throw "report_limit";issues.push({kind,path});}};
     try{entry(v,[],state);return {issues,valid:!issues.some(x=>x.kind==="missing_required"||x.kind==="type_mismatch"||(exact&&x.kind==="extra"))};}
     catch(e){if(e!=="work_limit"&&e!=="report_limit")throw e;return {error:e};}
   };
 }
 // An independent lookup/set oracle for unlimited budgets.
 function oracle(s,v,exact){
   const issues=[];
   function visit(n,val,path){
     if(n.kind!==val.kind){issues.push({kind:"type_mismatch",path});return;}
     if(n.kind!=="record")return;
     const map=new Map(val.v),fields=new Map(n.fields.map(f=>[f.key,f]));
     const keys=[...new Set([...map.keys(),...fields.keys()])].sort(compareKey);
     for(const k of keys){const f=fields.get(k),p=[...path,k];
       if(!f)issues.push({kind:"extra",path:p});
       else if(!map.has(k))issues.push({kind:f.required?"missing_required":"absent_optional",path:p});
       else visit(f.child,map.get(k),p);
     }
   }
   visit(s,v,[]);
   return {issues,valid:!issues.some(x=>x.kind==="missing_required"||x.kind==="type_mismatch"||(exact&&x.kind==="extra"))};
 }
 const strings=value("string",""),ints=value("int",0),none=value("none",null);
 const leaves=[ints,strings,none];
 for(const x of [absent,ints,strings,none])for(const y of [absent,ints,none])for(const z of [absent,strings]){
   leaves.push(rec([["x",x],["y",y],["z",z]].filter(([,v])=>v!==absent)));
 }
 const schemas=[schema,record([["a",false,I],["b",true,leaf]]),record([["b",true,record([["x",false,S]])]]),record([])];
 let equivalence=0,oracleChecks=0,errors=0;
 for(const target of schemas){
   const staticPath=engine(target,true),runtimePath=engine(target,false);
   for(const a of [absent,ints,strings,none])for(const b of [absent,...leaves])for(const extra of [absent,strings]){
     const entries=[["a",a],["b",b],["extra",extra]].filter(([,v])=>v!==absent);
     const input=rec(entries),reverse=rec(entries.slice().reverse());
     for(const exact of [true,false]){
       const expected=oracle(target,input,exact);
       assert(JSON.stringify(runtimePath(input,exact,100,100))===JSON.stringify(expected),"oracle");oracleChecks++;
       for(const work of [0,1,2,3,5,8,13,100])for(const cap of [0,1,2,4,100]){
         const s=staticPath(input,exact,work,cap),d=runtimePath(reverse,exact,work,cap);
         assert(JSON.stringify(s)===JSON.stringify(d),"equivalence/order/budget");
         if(s.error){assert(Object.keys(s).length===1,"no partial success");errors++;}
         equivalence++;
       }
     }
   }
 }
 return {equivalence,oracleChecks,errors};
}
console.log(JSON.stringify(run()));
