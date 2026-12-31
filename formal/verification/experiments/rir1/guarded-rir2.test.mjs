// Host acceptance fixture. Both regions and the immutable guard are prescribed
// independently. The emitted conditional must correspond to those exact arms.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {lowerGuardedLayout}=await import(pathToFileURL(resolve(process.argv[2],'src/rir2-branch.mjs')));
const dir=mkdtempSync(join(tmpdir(),'guarded-'));
const file=x=>join(dir,x);
const meta={ownership:'owned',mutable:true};
const word=value=>({...meta,kind:'scalar',type:'mod8',value});
const root={...meta,kind:'record',fields:[
  {name:'pair',node:{...meta,kind:'array',length:2,items:[word(251n),word(4n)]}},
  {name:'flag',node:{...word(0n),mutable:false}}
]};
const add={op:'a',dst:'pair[0]',src:'pair[1]'};
const artifact=lowerGuardedLayout(root,'flag',[{repeat:2,body:[add]}],[{...add,op:'w'}]);
const expected=['RIR2 08 03\na0001\na0001\n','RIR2 08 03\nw0001\n'];
function validate(result) {
  assert.equal(result.guard,2);
  assert.equal(result.arms.length,2);
  let canonical='';
  for(const [idx,arm] of result.arms.entries()) {
    assert.equal(arm.rir,expected[idx]);
    for(const [name,data] of [['source',expected[idx]],['proof',arm.certificate],['esm',arm.module]])
      writeFileSync(file(name),data);
    const check=spawnSync(file('checker'),['source','proof','esm'].map(file));
    assert.equal(check.status,0);
    canonical+=arm.module.replaceAll(/export function (forward|inverse)/g,'function $1'+idx);
  }
  for(const fn of ['forward','inverse'])
    canonical+='export function '+fn+'(r){\nif(r[2]===0n) '+fn+'0(r); else '+fn+'1(r);\n}\n';
  assert.equal(result.module,canonical);
}
try {
  const cc=spawnSync('gcc',['-std=c11','-O2','-Wall','-Wextra','-Werror','check-rir2.c','-o',file('checker')]);
  assert.equal(cc.status,0,String(cc.stderr));
  validate(artifact);
  for(const change of [
    {guard:1},{arms:artifact.arms.slice().reverse()},
    {module:artifact.module.replace('===0n','!==0n')},
    {module:artifact.module.replace('inverse0(r);','inverse1(r);')},
    {module:artifact.module+'\n'},
    {arms:artifact.arms.map(a=>({...a,certificate:a.certificate+'x'}))}
  ]) assert.throws(()=>validate({...artifact,...change}),assert.AssertionError);
  console.log('Guarded fixture passed and six altered artifacts rejected');
} finally { rmSync(dir,{recursive:true,force:true}); }
