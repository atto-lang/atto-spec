// Independent relational oracle. Byte stream order: graph, roots, pins, candidate.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const ALL=7, hash=createHash('sha256');
const decisions=new Uint8Array(512*8*8*8);let cases=0;
for(let enc=0;enc<512;enc++) {
  const e=[enc&7,(enc>>3)&7,(enc>>6)&7];
  for(let r=0;r<=7;r++)for(let p=0;p<=7;p++)for(let c=0;c<=7;c++){
    let live=r|p|(ALL&~c);
    for(;;){let next=live;for(let i=0;i<3;i++)if(live&(1<<i))next|=e[i];if(next===live)break;live=next;}
    const dead=c&~live;assert.equal(dead&(r|p),0);decisions[cases++]=dead;
  }
}
assert.equal(cases,decisions.length);
console.log(`HOST_REFERENCE_ONLY cases=${cases} sha256=${hash.update(decisions).digest('hex')}`);
