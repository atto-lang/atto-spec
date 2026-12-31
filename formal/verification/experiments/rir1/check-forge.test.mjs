// node --jitless check-forge.test.mjs /path/to/atto-source.forge
// Validation only. Never execute bytes supplied by either emitter or mutations.
import {strict as assert} from 'node:assert';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const cpp=resolve(process.argv[2],'experiments/rir2.cpp');
const c=fileURLToPath(new URL('check-forge.c',import.meta.url));
const root=mkdtempSync(join(tmpdir(),'check-forge-'));
const cc=join(root,'check'), gen=join(root,'gen'), src=join(root,'src'), bin=join(root,'bin');
function run(cmd,args,status,input) {
  const res=spawnSync(cmd,args,{input,timeout:60000});
  assert.equal(res.status,status,res.error?.message || res.stderr?.toString() || cmd);
  assert.equal(res.stderr.length,0);
  if(status!==0) assert.equal(res.stdout.length,0);
  return res.stdout;
}
let valid=0, rejected=0;
function check(source,text,pass) {
  writeFileSync(src,source);
  writeFileSync(bin,text);
  const out=run(cc,[src,bin],pass?0:1);
  if(pass) {
    assert.equal(out.toString(),String(text.length/2)+'\n');
    valid++;
  } else rejected++;
}
try {
  const flags=['-Wall','-Wextra','-Werror','-O2','-fsanitize=undefined','-fno-sanitize-recover=all'];
  run('gcc',['-std=c11',...flags,c,'-o',cc],0);
  run('g++',['-std=c++20',...flags,cpp,'-o',gen],0);
  run(cc,[],2);
  run(cc,[src,bin],2);
  const rows='a0015\ns1500\nx0309\nw0001\n';
  for(const width of ['08','16','32','64']) {
    const head='RIR2 '+width+' 16\n', source=head+rows;
    const bytes=run(gen,[],0,source);
    check(source,bytes,true);
    for(const row of ['a0001','s0100','w0001','x0100']) {
      const small='RIR2 '+width+' 02\n'+row+'\n';
      check(small,run(gen,[],0,small),true);
    }
    const full=head+rows.repeat(64);
    check(full,run(gen,[],0,full),true);
    // Mutually consistent but for a different source.
    check(source,run(gen,[],0,source.replace('a0015','s0015')),false);
    check(source,Buffer.concat([bytes,Buffer.from([0x90])]),false);
    check(source,bytes.subarray(0,-1),false);
    check(source,bytes.subarray(bytes.length/2),false);
    for(let i=0;i<bytes.length;i+=(width==='64'?1:7)) {
      const corrupt=Buffer.from(bytes);
      corrupt[i]^=1;
      check(source,corrupt,false);
    }
  }
  // Hand-encoded add/sub with no displacement at slot zero.
  const h='RIR2 08 02\n';
  const code=Buffer.from('8a47010007c38a47012807c3','hex');
  check(h+'a0001\n',code,true);
  // Semantically equivalent disp8=0 spelling violates the canonical profile.
  check(h+'a0001\n',Buffer.from('8a4701004700c38a4701284700c3','hex'),false);
  // Coherent self-alias and wrong slot count cannot be admitted.
  check(h+'a0000\n',Buffer.from('8a070007c38a072807c3','hex'),false);
  check(h+'a0002\n',Buffer.from('8a47020007c38a47022807c3','hex'),false);
  const f=code.subarray(0,5), i=code.subarray(6,11), ret=Buffer.from([0xc3]);
  const repeat=(b,n)=>Array(n).fill(b);
  for(const n of [0,256,257])
    check(h+'a0001\n'.repeat(n),Buffer.concat([...repeat(f,n),ret,...repeat(i,n),ret]),n===256);
  for(const bad of ['RIR2 07 02\n','RIR2 08 17\n','RIR2 08 01\n','RIR2 08 0:\n','RIR2 8 02\n'])
    check(bad+'a0001\n',code,false);
  for(const bad of ['a0001','a0001\r\n','a0001\n\0','z0001\n','a00+1\n','a0:01\n'])
    check(h+bad,code,false);
  console.log({valid,rejected,operational:2});
} finally {rmSync(root,{recursive:true,force:true});}
