// MODEL_ONLY: 3 classes, 3 stable IDs, independent ordered-list oracle; not physical allocator refinement.
function suite(){
 const N=3,S=3, initial={heads:[-1,-1,-1],nodes:[null,null,null],bits:0,count:0},key=JSON.stringify;
 function explore(mut=""){
  const q=[{x:initial,oracle:[[],[],[]]}],seen=new Set([key(q[0])]);let edges=0,accept=0,deny=0;
  for(let i=0;i<q.length;i++){
   const s=q[i],ops=[...Array.from({length:S+1},(_,id)=>Array.from({length:N+1},(_,c)=>({op:"insert",id,c}))).flat(),...Array.from({length:S+1},(_,id)=>({op:"remove",id})),...Array.from({length:N+1},(_,c)=>({op:"take",c}))];
   for(const op of ops){
    const t=JSON.parse(key(s)),x=t.x,o=t.oracle;
    const insert=(id,c)=>{if(id>=S||c>=N||x.nodes[id])return false;const h=x.heads[c];if(h>=0)x.nodes[h].prev=id;x.nodes[id]={c,prev:-1,next:h};x.heads[c]=id;x.bits|=1<<c;x.count++;return true;};
    const remove=id=>{if(id>=S||!x.nodes[id])return -1;const n=x.nodes[id];if(n.prev>=0)x.nodes[n.prev].next=n.next;else x.heads[n.c]=n.next;if(n.next>=0&&mut!=="omit_backlink")x.nodes[n.next].prev=n.prev;x.nodes[id]=null;if(x.heads[n.c]<0&&mut!=="stale_bit")x.bits&=~(1<<n.c);x.count--;return n.c;};
    const choose=c=>{if(c>=N)return -1;const eligible=x.bits&(~0<<c);if(!eligible)return -1;const lowest=eligible&-eligible;return x.heads[31-Math.clz32(lowest)];};
    let expected,actual;
    if(op.op==="insert"){expected=op.id<S&&op.c<N&&!o.some(l=>l.includes(op.id));actual=insert(op.id,op.c);if(expected)o[op.c].unshift(op.id);}
    else if(op.op==="remove"){expected=o.findIndex(l=>l.includes(op.id));actual=remove(op.id);if(expected>=0)o[expected].splice(o[expected].indexOf(op.id),1);}
    else{const c=o.findIndex((l,c)=>c>=op.c&&l.length);expected=c<0?-1:o[c].shift();actual=choose(op.c);if(actual>=0)remove(actual);}
    edges++;
    if(actual!==expected)return {bad:"oracle mismatch",edges};
    const ok=op.op==="insert"?actual:actual>=0;accept+=+ok;deny+=+!ok;
    if(!ok&&key(t)!==key(s))return {bad:"denial mutation",edges};
    let bits=0,count=0;const found=new Set();
    for(let c=0;c<N;c++){
      let p=-1,id=x.heads[c];const list=[];if(id>=0)bits|=1<<c;
      while(id>=0){if(id>=S||found.has(id)||!x.nodes[id]||x.nodes[id].c!==c||x.nodes[id].prev!==p)return {bad:"link invariant",edges};found.add(id);list.push(id);count++;p=id;id=x.nodes[id].next;}
      if(list.join()!==o[c].join())return {bad:"membership mismatch",edges};
    }
    if(bits!==x.bits||count!==x.count||x.nodes.some((n,id)=>!!n!==found.has(id)))return {bad:"bitmap or count invariant",edges};
    const k=key(t);if(!seen.has(k)){seen.add(k);q.push(t);}
   }
  }
  return {states:seen.size,edges,accept,deny};
 }
 const baseline=explore(),mutants=["omit_backlink","stale_bit"].map(m=>({m,...explore(m)}));
 if(baseline.bad||mutants.some(m=>!m.bad))throw Error("model");
 return {baseline,mutants};
}
console.log(JSON.stringify(suite()));
