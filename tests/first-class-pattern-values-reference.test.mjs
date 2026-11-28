// Host reference only; not compiler or guest evidence.
function model(){
 const values=[{tag:"int",v:5},{tag:"int",v:0},{tag:"int",v:-1},{tag:"string",v:"5"},{tag:"bool",v:true},{tag:"float",v:5}];
 const patterns=[{kind:"on",v:values[0]},{kind:"on",v:values[1]},{kind:"on",v:values[3]},{kind:"is",tag:"int"},{kind:"is",tag:"string"},{kind:"is",tag:"bool"},{kind:"is",tag:"float"}];
 const matrix=[[1,0,0,0,0,0],[0,1,0,0,0,0],[0,0,0,1,0,0],[1,1,1,0,0,0],[0,0,0,1,0,0],[0,0,0,0,1,0],[0,0,0,0,0,1]];
 // Restricted nominal tagged scalar model. Numeric cross-type equality is deliberately
 // outside this slice: only on literals with an explicitly fixed comparison domain.
 const eq=(p,x)=>p.kind==="on"?p.v.tag===x.tag&&p.v.v===x.v:p.kind==="is"?p.tag===x.tag:false;
 const check=(ok,why)=>{if(!ok)throw Error(why)};
 const lists=[[]]; for(let n=1;n<=3;n++){const prev=lists.filter(a=>a.length===n-1);for(const a of prev)for(let i=0;i<patterns.length;i++)lists.push([...a,i]);}
 function select(input, ids, accept=eq){let count=0;const v=input();for(const i of ids){count++;if(accept(patterns[i],v))return {i,count};}return {i:-1,count};}
 let cases=0;for(let j=0;j<values.length;j++)for(const ids of lists){
  const k=ids.findIndex(i=>matrix[i][j]===1);let reads=0;
  const actual=select(()=>{reads++;return values[j]},ids);
  check(reads===1,"subject");check(actual.i===(k<0?-1:ids[k]),"priority");check(actual.count===(k<0?ids.length:k+1),"short circuit");cases++;
 }
 let mutants=0;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(!same(select(()=>values[0],[0,3]),select(()=>values[0],[3,0])))mutants++;
 if(!same(select(()=>values[3],[3]),select(()=>values[3],[3],(p,x)=>p.kind==="is"?true:eq(p,x))))mutants++;
 if(!same(select(()=>values[0],[0,3]),{i:0,count:2}))mutants++;
 if(!same(select(()=>values[3],[0]),select(()=>values[3],[0],(p,x)=>p.kind==="on"?String(p.v.v)===String(x.v):eq(p,x))))mutants++;
 check(mutants===4,"counterexample controls");
 return {lists:lists.length,values:values.length,cases,mutants};
}
console.log(JSON.stringify(model()));
