// Bounded weak upgrade and retirement authorization; serialized host abstraction.
import assert from 'node:assert/strict';
const initial={g:0,phase:'free',strong:0,pin:false,weak:0,charge:0};
const ops=['alloc','retain','drop','pin','unpin','weak','retire','release','fail_release','upgrade1','upgrade2'];
function step(s,op,m=''){
  const live=s.phase==='live';
  switch(op){
    case 'alloc':return s.phase==='free'&&s.g<2?{...s,g:s.g+1,phase:'live',strong:1,charge:1}:null;
    case 'retain':return live&&s.strong>0&&s.strong<2?{...s,strong:s.strong+1}:null;
    case 'drop':return live&&s.strong>0?{...s,strong:s.strong-1}:null;
    case 'pin':return live&&s.strong>0&&!s.pin?{...s,pin:true}:null;
    case 'unpin':return live&&s.pin?{...s,pin:false}:null;
    case 'weak':return live&&s.strong>0?{...s,weak:s.weak|(1<<(s.g-1))}:null;
    case 'retire':return live&&s.strong===0&&!s.pin?{...s,phase:'retired'}:null;
    case 'release':return s.phase==='retired'?{...s,phase:'free',charge:0}:null;
    case 'fail_release':return s.phase==='retired'?s:null;
    default:{const g=Number(op.at(-1));
      if(!(s.weak&(1<<(g-1)))||(m!=='retired_upgrade'&&!live)||(m!=='stale_upgrade'&&g!==s.g)||s.strong===2||(m!=='resurrect'&&s.strong===0))return null;
      return {...s,strong:s.strong+1};}
  }
}
function verify(s,op,t){
  const live=s.phase==='live';let ok;
  switch(op){
    case 'alloc':ok=s.phase==='free'&&s.g<2;break;
    case 'retain':ok=live&&s.strong>0&&s.strong<2;break;
    case 'drop':ok=live&&s.strong>0;break;
    case 'pin':ok=live&&s.strong>0&&!s.pin;break;
    case 'unpin':ok=live&&s.pin;break;
    case 'weak':ok=live&&s.strong>0;break;
    case 'retire':ok=live&&s.strong===0&&!s.pin;break;
    case 'release':case 'fail_release':ok=s.phase==='retired';break;
    default:{const g=Number(op.at(-1));ok=live&&s.strong>0&&s.strong<2&&g===s.g&&Boolean(s.weak&(1<<(g-1)));}
  }
  assert.equal(t!==null,ok);if(!t)return;
  assert.equal(t.charge,t.phase==='free'?0:1);
  if(t.phase!=='live'){assert.equal(t.strong,0);assert.equal(t.pin,false);}
  assert.ok(t.strong>=0&&t.strong<=2);
  if(op.startsWith('upgrade'))assert.deepEqual(t,{...s,strong:s.strong+1});
  if(op==='fail_release')assert.deepEqual(t,s);
}
// A retired-upgrade mutant must independently bypass the zero-count gate.
function mutantStep(s,op,m){if(m==='retired_upgrade'&&op.startsWith('upgrade')&&s.phase==='retired'&&Number(op.at(-1))===s.g&&(s.weak&(1<<(s.g-1))))return {...s,strong:1};return step(s,op,m);}
const q=[initial],seen=new Set([JSON.stringify(initial)]);let decisions=0,accepted=0;
for(let i=0;i<q.length;i++)for(const op of ops){const s=q[i],t=step(s,op);verify(s,op,t);decisions++;if(t){accepted++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push(t);}}}
const witnesses={};for(const m of ['stale_upgrade','resurrect','retired_upgrade']){let n=0;for(const s of q)for(const op of ops){try{verify(s,op,mutantStep(s,op,m));}catch{n++;}}assert.ok(n,m);witnesses[m]=n;}
console.log(JSON.stringify({status:'HOST_MODEL_ONLY',states:q.length,decisions,accepted,rejected:decisions-accepted,witnesses}));
