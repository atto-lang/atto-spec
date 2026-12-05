// Research draft: Explore multiparty protocol projection and branch knowledge
// Maty / multiparty session types; extends verified-core-protocol-mailbox-v1.md, not a replacement.
// Scope: host-only finite oracle. NOT guest/compiler/runtime evidence or a general proof.
// Run: node scripts/research-multiparty-projection-v1.mjs
(function suite(){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const project=(trace,role)=>trace.filter(e=>e.from===role||e.to===role).map(e=>[e.from===role?"send":"recv",e.from===role?e.to:e.from,e.tag]);
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const branchKnown=(left,right,decider,roles)=>roles.every(r=>{const a=project(left,r),b=project(right,r); if(r===decider||eq(a,b))return true;let i=0;while(i<a.length&&i<b.length&&eq(a[i],b[i]))i++;return !!a[i]&&!!b[i]&&a[i][0]==="recv"&&b[i][0]==="recv"&&a[i][1]===b[i][1]&&a[i][2]!==b[i][2];});
 const e=(from,to,tag)=>({from,to,tag});const roles=["client","coordinator","worker"];
 const yes=[e("coordinator","worker","prepare"),e("worker","client","ok")],no=[e("coordinator","worker","abort"),e("worker","client","failed")];
 check(branchKnown(yes,no,"coordinator",roles),"distinguishable branches");
 check(!branchKnown([e("worker","client","ok")],[e("worker","client","failed")],"coordinator",roles),"uninformed sender");
 check(!branchKnown(yes,[],"coordinator",roles),"silent branch");
 check(eq(project(yes,"worker"),[["recv","coordinator","prepare"],["send","client","ok"]]),"projection order");
 check(branchKnown(yes,yes,"coordinator",roles),"identical local branches");
})();
console.log("host model assertions passed");
