// node --jitless check-rir2.test.mjs /path/to/atto-source.js
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'rir2-'));
const exe=join(dir,'check'), src=join(dir,'src'), inv=join(dir,'inv'), esm=join(dir,'step.mjs');
function run(cmd,args,status) {
  const result=spawnSync(cmd,args,{encoding:'utf8',timeout:15000});
  assert.equal(result.status,status,result.stderr || String(result.error));
  assert.equal(result.stderr,'');
  assert.equal(result.stdout,'');
}
const {lowerRir2}=await import(pathToFileURL(resolve(process.argv[2],'src/rir2.mjs')));
const a='RIR2 08 16\na0015\ns1209\nx0310\nw1500\n';
const b='INV2 08 16\nw1500\nx0310\na1209\ns0015\n';
const canonical=lowerRir2(Buffer.from(a)).module;
let accepted=0,rejected=0;
function check(source,certificate,expected,module=canonical) {
  writeFileSync(src,source);
  writeFileSync(inv,certificate);
  writeFileSync(esm,module);
  run(exe,[src,inv,esm],expected);
  if(expected===0) accepted++; else rejected++;
}
try {
  run('gcc',['-std=c11','-O2','-Wall','-Wextra','-Werror','-fsanitize=undefined',
    '-fno-sanitize-recover=all','check-rir2.c','-o',exe],0);
  run(exe,[],2);
  run(exe,[src,inv],2);
  run(exe,[src,inv,esm],2);
  check(a,b,0);
  for(const invalid of [b.replace('08','16'),b.replace('16','15'),
      b.replace('s0015','a0015'),b.replace('w1500','w0015'),
      b.replace('w1500\nx0310','x0310\nw1500'),b+'\0',b.slice(0,-1),a]) check(a,invalid,1);
  for(const header of ['00 02','8 02','08 01','08 17','24 02','08 2','08 0:','08\t02','08 02\r'])
    check('RIR2 '+header+'\nx0001\n','INV2 '+header+'\nx0001\n',1);
  for(const body of ['','x0000\n','w0101\n','x0200\n','x0002\n','x0:01\n',
      'x00-1\n','z0001\n','x0001\r\n','x0001','x0001\n'.repeat(257),'x0001\n\0'])
    check('RIR2 64 02\n'+body,'INV2 64 02\n'+body,1);
  // The alternative pair round-trips, but implements another input.
  const other=lowerRir2(Buffer.from(a.replace('a0015','s0015')));
  check(a,other.certificate,1,other.module);
  check(a,b,1,other.module);
  for(const artifact of ['',canonical.slice(0,-1),canonical+'\0',canonical+';\n',
        canonical.replace('asUintN(8','asUintN(16'),canonical.replace('r[15]','r[14]'),
        canonical.replace('inverse','forward'),canonical.replace('r[0]-','r[0]+')]) {
    assert.notEqual(artifact,canonical);
    check(a,b,1,artifact);
  }
  for(let i=0;i<canonical.length;i++)
    check(a,b,1,canonical.slice(0,i)+'!'+canonical.slice(i+1));
  assert.equal(lowerRir2(Buffer.from(a)).certificate,b);
  for(const width of ['08','16','32','64']) {
    for(const [slots,body] of [['02','s0100\n'],['16','a0015\ns1209\nx0310\nw1500\n'.repeat(64)]]) {
      const source='RIR2 '+width+' '+slots+'\n'+body;
      const result=lowerRir2(Buffer.from(source));
      check(source,result.certificate,0,result.module);
    }
  }
  console.log({accepted,rejected,operational:3});
} finally { rmSync(dir,{recursive:true,force:true}); }
