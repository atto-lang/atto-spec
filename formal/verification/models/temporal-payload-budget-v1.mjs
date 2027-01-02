// MODEL_ONLY: two existing slots, bounded extents, candidate payload ceiling; no Rust execution or refinement claim.
function suite(){
 const cases=[];for(let cap=0;cap<=4;cap++)for(let a=0;a<=4;a++)for(let b=0;b<=4;b++)for(let d=0;d<4;d++)for(let n=0;n<=5;n++)cases.push({cap,a,b,d,n});
 let total=0,denied=0,accepted=0,retiring=0,mutants={omitRetiring:0,earlyDebit:0,loseOrphan:0};
 for(const {cap,a,b,d,n} of cases){
   const sizes=[a,b];const used=a+b;if(used>cap)continue;
   const live=sizes.reduce((s,x,i)=>s+((d&(1<<i))?0:x),0);
   const ret=used-live;
   const expected=BigInt(used)+BigInt(n)<=BigInt(cap);
   const got=used<=cap&&n<=cap-used;
   if(expected!==got)throw Error("admission");
   total++;if(got)accepted++;else denied++;if(ret)retiring++;
   if((live+n<=cap)!==expected)mutants.omitRetiring++;
   if(ret&&((used-ret+n<=cap)!==expected))mutants.earlyDebit++;
   if(got&&n){const charged=used+n;const orphan={phase:"retiring",n};
     if(charged!==used+orphan.n||charged>cap)throw Error("orphan accounting");
     if(used!==charged)mutants.loseOrphan++;
   }
 }
 if(Object.values(mutants).some(x=>!x))throw Error("negative control");
 return {total,accepted,denied,retiring,mutants};
}
console.log(JSON.stringify(suite()));
