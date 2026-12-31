// Linux x86-64 only. Never link the emitter's object. Rewrap only validated
// bytes at independently derived entry offsets in a private build directory.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

export function x86Lane(dir,run,flags,emit) {
  const file=name=>join(dir,name);
  const check=file('check-x86'), raw=file('text.bin'), obj=file('step.o');
  run('gcc',['-std=c11',...flags,'check-x86.c','-o',check]);
  return (id,sourcePath,src,input,expected)=>{
    const assembly=run(emit,['--x86-64'],src);
    run('as',['--64','-o',obj,'-'],assembly);
    run('objcopy',['-O','binary','-j','.text',obj,raw]);
    const bytes=readFileSync(raw);
    if(id===0) {
      for(let k=0;k<bytes.length;k++) {
        const bad=Buffer.from(bytes);
        bad[k]^=1;
        writeFileSync(raw,bad);
        run(check,[sourcePath,raw],undefined,1);
      }
      for(const bad of [bytes.subarray(0,-1),Buffer.concat([bytes,Buffer.from([0])])]) {
        writeFileSync(raw,bad);
        run(check,[sourcePath,raw],undefined,1);
      }
      writeFileSync(raw,bytes);
      const wrong=file('wrong.rir');
      for(const bad of [src.replace('a01','s01'),src.replace('a01','a00'),src+'a',src+'\0'+'01\n']) {
        writeFileSync(wrong,bad);
        run(check,[wrong,raw],undefined,1);
      }
      console.log(bytes.length+6,'negative x86 cases');
    }
    const offset=Number(run(check,[sourcePath,raw]));
    assert.equal(offset*2,bytes.length);
    const data=buf=>Array.from(buf).join(',');
    const trusted=`.section .rir1,"ax",@progbits
.global forward, inverse
forward:
.byte ${data(bytes.subarray(0,offset))}
inverse:
.byte ${data(bytes.subarray(offset))}
.section .note.GNU-stack,"",@progbits
`;
    const wrapper=file('checked.s'), exe=file('checked'), linked=file('linked.bin');
    writeFileSync(wrapper,trusted);
    run('gcc',['-std=c11',...flags,'driver.c',wrapper,'-o',exe]);
    run('objcopy',['-O','binary','-j','.rir1',exe,linked]);
    assert.deepEqual(readFileSync(linked),bytes);
    assert.equal(Number(run(check,[sourcePath,linked])),offset);
    assert.deepEqual(run(exe,[],input).trim().split('\n'),expected);
  };
}
