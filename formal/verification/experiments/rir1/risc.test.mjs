// Cross assembly and byte validation on the host. No foreign code execution.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'rir1-risc-'));
function run(cmd,args,input,status=0) {
  const r=spawnSync(cmd,args,{input,timeout:30000});
  assert.equal(r.status,status,String(r.error??r.stderr));
  assert.equal(r.stderr.length,0);
  if(status) assert.equal(r.stdout.length,0);
  return r.stdout;
}
const emit=join(dir,'emit'), asm=join(dir,'asm'), check=join(dir,'check');
const ir=join(dir,'step.rir'), bin=join(dir,'step.bin');
const flags=['-O2','-Wall','-Wextra','-Werror','-fsanitize=undefined','-fno-sanitize-recover=all'];
try {
  run('g++',['-std=c++17',...flags,resolve(process.argv[2],'experiments/rir1.cpp'),'-o',emit]);
  run('gcc',['-std=c11',...flags,'assemble-risc.c','-lLLVM-19','-o',asm]);
  run('gcc',['-std=c11',...flags,'check-risc.c','-o',check]);
  const all=[];
  for(const op of 'asxw') for(let d=0;d<4;d++) for(let s=0;s<4;s++)
    if(d!==s) all.push(op+d+s+'\n');
  for(const arch of ['aarch64','rv64']) {
    let rejected=0;
    const validate=(src,bytes,valid)=>{
      writeFileSync(ir,src);
      writeFileSync(bin,bytes);
      const result=run(check,[arch,ir,bin],undefined,valid?0:1);
      if(valid) assert.equal(String(result),String(bytes.length/2)+'\n');
      else rejected++;
    };
    const sample=readFileSync('step.rir','utf8');
    for(const src of [sample,'RIR1\na01\n','RIR1\n'+all.join(''),'RIR1\n'+'w30\n'.repeat(256)]) {
      const bytes=run(asm,[arch],run(emit,['--'+arch],src));
      assert.equal(bytes.length,8+32*(src.length-5)/4);
      validate(src,bytes,true);
      if(src!==sample) continue;
      for(let i=0;i<bytes.length;i++) {
        const copy=Buffer.from(bytes);
        copy[i]^=1;
        validate(src,copy,false);
      }
      validate(src,bytes.subarray(0,-1),false);
      validate(src,Buffer.concat([bytes,Buffer.of(0)]),false);
      for(const other of [src.replace('a01','s01'),src.replace('a01','a00'),src+'x01','RIR1\n'+'w03\n'.repeat(257)])
        validate(other,bytes,false);
      const alt=arch==='rv64'?'aarch64':'rv64';
      validate(src,run(asm,[alt],run(emit,['--'+alt],src)),false);
    }
    console.log(arch,'4 accepted',rejected,'rejected');
  }
} finally { rmSync(dir,{recursive:true,force:true}); }
