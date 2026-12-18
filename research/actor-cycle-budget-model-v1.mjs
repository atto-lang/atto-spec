// Host-only fully charged dense trial-deletion decision, immutable snapshot.
import assert from 'node:assert/strict';
const N=3, ALL=7, bit=i=>1<<i;
function closure(e,r){for(;;){let t=r;for(let i=0;i<N;i++)if(r&bit(i))t|=e[i];if(t===r)return r;r=t;}}
function run(e,r,p,c,budget,mutant=''){
  const counts=[],queue=[];let phase=0,i=0,j=0,head=0,marked=0,used=0,slices=0;
  const shade=k=>{if((c&bit(k))&&!(marked&bit(k))){marked|=bit(k);queue.push(k);}};
  while(phase<5){let charged=0,actual=0;
    while(charged<budget&&phase<5){actual++;if(!(mutant==='free_init'&&phase===0))charged++;
      if(phase===0){counts[i]=Number(Boolean(r&bit(i)))+Number(Boolean(p&bit(i)));if(++i===N){phase++;i=0;}}
      else if(phase===1){if(e[i]&bit(j))counts[j]++;if(++j===N){j=0;if(++i===N){phase++;i=0;}}}
      else if(phase===2){if((c&bit(i))&&(c&e[i]&bit(j)))counts[j]--;if(++j===N){j=0;if(++i===N){phase++;i=0;}}}
      else if(phase===3){if(counts[i]>0)shade(i);if(++i===N){phase=queue.length?4:5;i=0;}}
      else {if(e[queue[head]]&bit(j))shade(j);if(++j===N){j=0;if(++head===queue.length)phase=5;}}
    }
    assert.equal(actual,charged);assert.ok(charged>0&&charged<=budget);used+=charged;slices++;
    assert.ok(used<=3*N*N+2*N);
  }
  const dead=c&~marked;assert.equal(dead,c&~closure(e,r|p|(ALL&~c)));return {used,slices};
}
let cases=0,work=0,slices=0,max=0;
for(let enc=0;enc<512;enc++){const e=[enc&7,(enc>>3)&7,(enc>>6)&7];for(let r=0;r<=7;r++)for(let p=0;p<=7;p++)for(let c=0;c<=7;c++)for(const b of [1,2,4]){const t=run(e,r,p,c,b);cases++;work+=t.used;slices+=t.slices;max=Math.max(max,t.used);}}
assert.throws(()=>run([2,1,0],0,0,7,1,'free_init'));
assert.equal(cases,786432);console.log(JSON.stringify({status:'HOST_MODEL_ONLY',cases,work,slices,max,unaccountedInitializationRejected:true}));
