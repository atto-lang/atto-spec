import { createAuthorityReference } from './nonstop-committed-authority-v2.mjs';
const {init,entry,apply,certificates}=createAuthorityReference();
const s0=init({tenant:'t',cluster:'c',namespace:'ns',actor:'a',incarnation:'i'});
const g=entry(s0,'grant',{term:1,owner:'n1',epoch:1,previousOwner:null,previousEpoch:0});
const s=apply(s0,g,certificates(g)).state;
const e=entry(s,'command',{client:'client-a',id:'op',delta:1});
const full=certificates(e,['n1','n2','n3']);
const HOLE=Symbol('hole');
let checks=0,accepted=0,rejected=0;
for(const field of ['votes','acks']){
  const valid=full[field];
  const opts=[HOLE,null,undefined,...valid,{...valid[0],member:'outsider'},{...valid[0],binding:'wrong'},{...valid[0],durable:false}];
  for(let n=0;n<=3;n++)for(let k=0;k<opts.length**n;k++){
    let q=k; const a=new Array(n);
    for(let j=0;j<n;j++){const v=opts[q%opts.length];q=Math.floor(q/opts.length);if(v!==HOLE)a[j]=v;}
    let want=n>=2&&n<=3; const seen=new Set();
    for(let j=0;j<n;j++){
      const v=a[j];if(!Object.hasOwn(a,j)||!v||!valid.some(x=>x.member===v.member&&x.binding===v.binding&&v.durable===true)||seen.has(v.member))want=false;
      else seen.add(v.member);
    }
    const r=apply(s,e,{...full,[field]:a});
    if(r.ok!==want||(!want&&r.state!==s)|| (want&&(r.state.value!==1||r.state.outbox.length!==1)))throw Error(`${field}/${n}/${k}`);
    checks++;if(want)accepted++;else rejected++;
  }
}
console.log(JSON.stringify({checks,accepted,rejected}));
