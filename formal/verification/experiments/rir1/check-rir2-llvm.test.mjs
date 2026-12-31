// node --jitless check-rir2-llvm.test.mjs /path/to/atto-source.llvm
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const cpp=resolve(process.argv[2],'experiments/rir2.cpp');
const checker=fileURLToPath(new URL('check-rir2-llvm.c',import.meta.url));
const d=mkdtempSync(join(tmpdir(),'rir2-llvm-'));
const emit=join(d,'emit'), check=join(d,'check'), src=join(d,'input.rir'), ll=join(d,'module.ll');
let valid=0, invalid=0;
function run(cmd,args,status=0,input) {
  const result=spawnSync(cmd,args,{input,encoding:'utf8',timeout:60000});
  assert.equal(result.status,status,result.error?.message || result.stderr || cmd);
  assert.equal(result.stderr,'');
  if(status) assert.equal(result.stdout,'');
  return result.stdout;
}
function verify(source,ir,status) {
  writeFileSync(src,source);
  writeFileSync(ll,ir);
  assert.equal(run(check,[src,ll],status),'');
  if(status) invalid++; else valid++;
}
try {
  const flags=['-O2','-Wall','-Wextra','-Werror','-fsanitize=undefined','-fno-sanitize-recover=all'];
  run('gcc',['-std=c11',...flags,checker,'-o',check]);
  run('g++',['-std=c++17',...flags,cpp,'-o',emit]);
  run(check,[],2);
  run(check,[src,ll],2);
  for(const width of ['08','16','32','64']) {
    for(const [slots,rows] of [['02','a0001\n'],['16','a0015\ns1209\nx0310\nw1500\n'.repeat(64)]]) {
      const source='RIR2 '+width+' '+slots+'\n'+rows;
      verify(source,run(emit,[],0,source),0);
    }
  }
  const source='RIR2 64 03\na0001\nw0102\nx0200\ns0201\n';
  const ir=run(emit,[],0,source);
  verify(source,ir,0);
  for(const artifact of [
    '',ir.slice(0,-1),ir+'\0',ir+'; appended\n',ir.replace('forward','inverse'),
    ir.replace('i32 1','i32 0'),ir.replace('i64','i32'),ir.replace('align 1','align 8'),
    ir.replace('add i64','add nsw i64'),ir.replace('sub i64','sub nuw i64'),
    ir.replace('xor i64','or i64'),ir.replace('store i64 %s1','store i64 %d1'),
    ir.replace('store i64 %d1','store i64 %s1'),ir.replace('ptr %p0','ptr %p2'),
    ir.replace('ret void','unreachable'),ir.replace('@inverse','@undo'),
    ir.replace('add i64 %d0, %s0\n  store i64 %v0, ptr %p2','sub i64 %d0, %s0\n  store i64 %v0, ptr %p2'),
    run(emit,[],0,source.replace('a0001','s0001'))
  ]) {
    assert.notEqual(artifact,ir);
    verify(source,artifact,1);
  }
  const base='RIR2 64 02\n';
  const one=run(emit,[],0,base+'x0001\n');
  // Even self-consistent emitted loads cannot authorize destructive self-XOR.
  for(const [row,slot] of [['x0000','0'],['x0002','2']])
    verify(base+row+'\n',one.replaceAll('ptr %p1','ptr %p'+slot),1);
  for(const bad of [base,base+'x0001\n'.repeat(257),base+'x0001\r\n',base+'x0001',
      base+'x0000\n',base+'w0101\n',base+'a0200\n',base+'x0002\n',base+'z0001\n',
      base+'x00+1\n',base+'x0001\n\0','RIR2 64 17\nx0001\n','RIR2 64 01\nx0001\n',
      'RIR2 63 02\nx0001\n','RIR1\nx01\n']) {
    verify(bad,one,1);
    run(emit,[],1,bad);
  }
  console.log({valid,invalid,operational:2});
} finally {rmSync(d,{force:true,recursive:true});}
