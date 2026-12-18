// Host-only budgeted scrub and release receipts; graph retirement already authorized.
import assert from 'node:assert/strict';
const empty={g:0,phase:'free',root:false,pin:false,left:0,charge:0};
const init={lease:1,slots:[empty,empty]};
const ops=[{k:'handoff'}];
for(let i=0;i<2;i++)for(const k of ['alloc','drop','pin','unpin','retire'])ops.push({k,i});
for(let l=1;l<=2;l++)for(let b=0;b<=2;b++)ops.push({k:'scrub',l,b});
for(let i=0;i<2;i++)for(let g=1;g<=2;g++)for(let l=1;l<=2;l++)for(const ok of [false,true])ops.push({k:'receipt',i,g,l,ok});
function step(s,o,m=''){
  if(o.k==='handoff')return s.lease===1?{...s,lease:2}:null;
  const slots=s.slots.map(x=>({...x}));
  if(o.k==='scrub'){
    if(o.l!==s.lease&&m!=='stale_scrub')return null;
    let left=o.b;for(const x of slots)if(x.phase==='retired'){const n=Math.min(x.left,left);x.left-=n;left-=n;}
    return {...s,slots};
  }
  const x=slots[o.i];
  switch(o.k){
    case 'alloc':if(x.phase!=='free'||x.g===2)return null;Object.assign(x,{g:x.g+1,phase:'live',root:true,charge:1});break;
    case 'drop':if(x.phase!=='live'||!x.root)return null;x.root=false;break;
    case 'pin':if(x.phase!=='live'||!x.root||x.pin)return null;x.pin=true;break;
    case 'unpin':if(x.phase!=='live'||!x.pin)return null;x.pin=false;break;
    case 'retire':if(x.phase!=='live'||x.root||x.pin)return null;x.phase='retired';x.left=2;if(m==='early_refund')x.charge=0;break;
    case 'receipt':if(x.phase!=='retired'||(x.left&&m!=='early_receipt')||(o.g!==x.g&&m!=='stale_receipt')||o.l!==s.lease)return null;
      if(o.ok)Object.assign(x,{phase:'free',left:0,charge:0});break;
  }
  return {...s,slots};
}
function check(s,o,t){
  const x=s.slots[o.i];let eligible;
  if(o.k==='handoff')eligible=s.lease===1;
  else if(o.k==='scrub')eligible=o.l===s.lease;
  else if(o.k==='alloc')eligible=x.phase==='free'&&x.g<2;
  else if(o.k==='drop')eligible=x.phase==='live'&&x.root;
  else if(o.k==='pin')eligible=x.phase==='live'&&x.root&&!x.pin;
  else if(o.k==='unpin')eligible=x.phase==='live'&&x.pin;
  else if(o.k==='retire')eligible=x.phase==='live'&&!x.root&&!x.pin;
  else eligible=x.phase==='retired'&&x.left===0&&o.g===x.g&&o.l===s.lease;
  assert.equal(t!==null,eligible);if(!t)return;
  for(const y of t.slots){assert.equal(y.charge,Number(y.phase!=='free'));assert.ok(y.left>=0&&y.left<=2);if(y.phase!=='live')assert.ok(!y.root&&!y.pin);if(y.phase!=='retired')assert.equal(y.left,0);}
  if(o.k==='scrub'){
    const before=s.slots.reduce((n,y)=>n+y.left,0),after=t.slots.reduce((n,y)=>n+y.left,0);assert.equal(before-after,Math.min(before,o.b));
    for(let i=0;i<2;i++)assert.deepEqual({...t.slots[i],left:s.slots[i].left},s.slots[i]);
  }
  if(o.k==='receipt'&&!o.ok)assert.deepEqual(t,s);
}
const q=[init],seen=new Set([JSON.stringify(init)]);let decisions=0,accepted=0;
const witnesses={early_refund:0,early_receipt:0,stale_receipt:0,stale_scrub:0};
for(let i=0;i<q.length;i++)for(const o of ops){const s=q[i],t=step(s,o);check(s,o,t);decisions++;if(t){accepted++;const key=JSON.stringify(t);if(!seen.has(key)){seen.add(key);q.push(t);}}
  for(const m of Object.keys(witnesses)){try{check(s,o,step(s,o,m));}catch{witnesses[m]++;}}}
for(const n of Object.values(witnesses))assert.ok(n>0);
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,decisions,accepted,rejected:decisions-accepted,witnesses}));
