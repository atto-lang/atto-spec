// Bounded joint-quorum set and certificate reference; not a Raft implementation.
function verifyJointQuorum(){
 const N=5, all=(1<<N)-1;
 const pop=x=>{let n=0;while(x){n+=x&1;x>>>=1;}return n;};
 const majority=(q,m)=>pop(q&m)>Math.floor(pop(m)/2);
 const require=(v,m)=>{if(!v)throw Error(m)};
 let configs=0,admissions=0,pairs=0,oldJoint=0,jointNew=0,jointJoint=0,unsafeDirect=0;
 let oldOnly=null,newOnly=null,direct=null;
 for(let old=1;old<=all;old++)for(let next=1;next<=all;next++){
  configs++;
  const union=old|next, oldQs=[],newQs=[],jointQs=[];
  for(let q=1;q<=all;q++){
   if(q&~union)continue;
   const o=majority(q,old),n=majority(q,next);
   // Independent cardinality oracle: strictly more members than the complement.
   require(o===(pop(q&old)>pop(old&~q))&&n===(pop(q&next)>pop(next&~q)),"threshold mismatch");
   admissions++;
   if(!(q&~old)&&o)oldQs.push(q);
   if(!(q&~next)&&n)newQs.push(q);
   if(o&&n)jointQs.push(q);
   require(!(o&&n)||q!==0,"empty quorum");
  }
  for(const a of oldQs)for(const b of jointQs){require((a&b)!==0,"old/joint disjoint");oldJoint++;pairs++;}
  for(const a of jointQs)for(const b of newQs){require((a&b)!==0,"joint/new disjoint");jointNew++;pairs++;}
  for(const a of jointQs)for(const b of jointQs){require((a&b)!==0,"joint/joint disjoint");jointJoint++;pairs++;}
  for(const a of oldQs)for(const b of newQs)if(!(a&b)){
   unsafeDirect++;direct??={old,next,a,b};
   oldOnly??={old,next,acceptedWithOldOnly:a,newQuorum:b};
   newOnly??={old,next,oldQuorum:a,acceptedWithNewOnly:b};
  }
 }
 require(direct&&oldOnly&&newOnly,"negative controls missing");
 // Certificates are bound to an externally trusted phase, config, term, index and prefix.
 const expected={phase:"joint",configuration:"old:7/new:28",term:3,index:4,prefix:"p4"};
 const cert=(q)=>({...expected,voters:Array.from({length:N},(_,i)=>i).filter(i=>q&(1<<i))});
 function accept(c,mutant=""){
  if(!c||!Array.isArray(c.voters)||c.voters.some(i=>!Number.isInteger(i)||i<0||i>=N))return false;
  if(mutant!=="no-binding"&&["phase","configuration","term","index","prefix"].some(k=>c[k]!==expected[k]))return false;
  if(mutant!=="duplicates"&&new Set(c.voters).size!==c.voters.length)return false;
  const count=m=>c.voters.filter(i=>m&(1<<i)).length;
  return count(7)>=2&&count(28)>=2;
 }
 const good=cert(21);require(accept(good),"good certificate rejected");
 const defects=[{...good,phase:"old"},{...good,configuration:"other"},{...good,term:2},{...good,index:3},{...good,prefix:"other"}];
 for(const c of defects){require(!accept(c)&&accept(c,"no-binding"),"binding negative control");}
 const duplicate={...good,voters:[2,2]};require(!accept(duplicate)&&accept(duplicate,"duplicates"),"duplicate control");
 require(!accept({...good,voters:[0,2,5]}),"foreign member");
 return {status:"PASS",configs,admissions,pairs,oldJoint,jointNew,jointJoint,unsafeDirect,controls:{direct,oldOnly,newOnly,binding:5,duplicate:1,foreignMember:1},scope:"finite set intersection plus abstract certificate admission; trusted configuration and phase, no membership transition protocol, crash, network, cryptography or Raft refinement"};
}
console.log(JSON.stringify(verifyJointQuorum()));
