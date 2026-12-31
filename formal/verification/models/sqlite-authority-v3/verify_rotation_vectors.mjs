import {readFileSync} from 'node:fs';
import {createHmac,timingSafeEqual} from 'node:crypto';
import assert from 'node:assert/strict';
const members=['n1','n2','n3'], max=9223372036854775807n;
const own=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const tok=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(x);
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const num=x=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x)&&BigInt(x)<=max;
const dense=x=>Array.isArray(x)&&Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i)).every(Boolean);
function bytes(e){
 const common=['kind','scope','config','term','index','prior','owner','epoch'];
 const tail=e?.kind==='grant'?['next_owner','next_epoch']:e?.kind==='command'?['client','id','delta']:null;
 if(!tail||!own(e,[...common,...tail])||!dense(e.scope)||e.scope.length!==5||!e.scope.every(tok)||e.config!=='fixed-three-v2'||!['term','index','epoch'].every(k=>num(e[k]))||!hex(e.prior)||!members.includes(e.owner))throw Error('entry');
 if(e.kind==='grant'?(!members.includes(e.next_owner)||!num(e.next_epoch)):(!tok(e.client)||!tok(e.id)||!['-1','1'].includes(e.delta)))throw Error('fields');
 return JSON.stringify(['atto.authority.entry.v2',...[...common,...tail].map(k=>e[k])]);
}
function verify(e,rs,registry){try{
 const b=bytes(e);if(!own(registry,members)||!members.every(m=>dense(registry[m])&&registry[m].length===2&&Number.isSafeInteger(registry[m][0])&&registry[m][0]>0&&hex(registry[m][1]))||new Set(members.map(m=>registry[m][1])).size!==3)return false;
 if(!dense(rs)||rs.length<2||rs.length>3)return false;
 const seen=new Set();for(const r of rs){if(!own(r,['member','generation','mac'])||!members.includes(r.member)||seen.has(r.member)||r.generation!==registry[r.member][0]||!hex(r.mac))return false;
 const expected=createHmac('sha256',Buffer.from(registry[r.member][1],'hex')).update('atto.authority.rotating-commit.v1\0'+JSON.stringify([r.member,String(r.generation)])+'\0'+b).digest();
 if(!timingSafeEqual(expected,Buffer.from(r.mac,'hex')))return false;seen.add(r.member);}
 return true;
}catch{return false;}}
const v=JSON.parse(readFileSync(new URL('./rotation-vectors.json',import.meta.url),'utf8'));let valid=0;
for(const [rs,want] of v.checks){assert.equal(verify(v.entry,rs,v.registry),want);if(want)valid++;}
const good=v.checks.find(([r,w])=>w)[0];const sparse=[good[0]];sparse.length=2;
for(const bad of [sparse,[null,good[0]], [{...good[0],extra:1},good[1]]])assert.equal(verify(v.entry,bad,v.registry),false);
assert.equal(verify({...v.entry,index:'9223372036854775808'},good,v.registry),false);
assert.equal(verify({...v.entry,scope:['other',...v.entry.scope.slice(1)]},good,v.registry),false);
console.log(JSON.stringify({status:'PASS',cases:v.checks.length,valid,invalid:v.checks.length-valid,extra_controls:5}));
