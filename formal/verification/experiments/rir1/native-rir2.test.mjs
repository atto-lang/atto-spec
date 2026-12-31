// Run in this directory on Linux x86-64 with GCC, Node and libLLVM-19.
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

assert.equal(process.arch,'x64');
assert.equal(process.platform,'linux');
const {lowerRir2}=await import(pathToFileURL(resolve(process.argv[2],'src/rir2-core.mjs')));
const dir=mkdtempSync(join(tmpdir(),'rir2-native-'));
const file=name=>join(dir,name);
const two=n=>String(n).padStart(2,'0');
function run(command,args,input) {
  const r=spawnSync(command,args,{input,timeout:90000});
  assert.equal(r.status,0,String(r.error??r.stderr));
  assert.equal(r.stderr.length,0,String(r.stderr));
  return r.stdout;
}
function pack(r,size) {
  const bytes=Buffer.alloc(r.length*size);
  for(let i=0;i<r.length;i++) for(let j=0;j<size;j++)
    bytes[i*size+j]=Number((r[i]>>BigInt(j*8))&255n);
  return bytes;
}
try {
  const flags=['-O2','-Wall','-Wextra','-Werror'];
  run('g++',[...flags,'-std=c++17',resolve(process.argv[3],'experiments/rir2.cpp'),'-o',file('emit')]);
  for(const name of ['check-rir2','check-rir2-llvm','compile-rir2'])
    run('gcc',[...flags,'-std=c11',name+'.c','-o',file(name),...(name==='compile-rir2'?['-lLLVM-19']:[])]);
  run('gcc',[...flags,'-std=c11','-c','packed-driver.c','-o',file('driver.o')]);
  let pairs=0;
  for(const width of [8,16,32,64]) for(let n=2;n<=16;n++) {
    const size=width/8, m=1n<<BigInt(width);
    const rows=Array.from({length:n===16?256:2*n+3},(_,i)=>{
      const d=(7*i+Math.floor(i/7))%n;
      return ['asxw'[i%4],d,(d+1+i%(n-1))%n];
    });
    const src='RIR2 '+two(width)+' '+two(n)+'\n'+rows.map(([op,d,s])=>op+two(d)+two(s)+'\n').join('');
    const {certificate,module}=lowerRir2(Buffer.from(src));
    const js=file(width+'-'+n+'.mjs');
    writeFileSync(file('src'),src);
    writeFileSync(file('inv'),certificate);
    writeFileSync(js,module);
    writeFileSync(file('step.ll'),run(file('emit'),[],src));
    run(file('check-rir2'),[file('src'),file('inv'),js]);
    run(file('check-rir2-llvm'),[file('src'),file('step.ll')]);
    run(file('compile-rir2'),[file('step.ll'),file('step.o')]);
    run('gcc',[file('driver.o'),file('step.o'),'-o',file('native')]);
    const {forward,inverse}=await import(pathToFileURL(js));
    const inputs=[],expected=[];
    for(let k=0;k<128;k++) {
      const init=Array.from({length:n},(_,j)=>[0n,m-1n,m/2n,
        (BigInt(1+k*17+j)*0x971f0e33acb519dn)%m][(j+k)%4]);
      inputs.push(pack(init,size));
      const oracle=init.slice();
      for(const [op,d,s] of rows) {
        const a=oracle[d],b=oracle[s];
        if(op==='w') [oracle[d],oracle[s]]=[b,a];
        else oracle[d]=op==='x'?a^b:(op==='a'?a+b:a+m-b)%m;
      }
      const v=new BigUint64Array(init);
      for(const [i,step] of [forward,inverse,inverse,forward].entries()) {
        step(v);
        if(i===0) assert.deepEqual([...v],oracle);
        if(i%2) assert.deepEqual([...v],init);
        expected.push(pack(v,size));
      }
      pairs++;
    }
    assert.deepEqual(run(file('native'),[String(n*size)],Buffer.concat(inputs)),Buffer.concat(expected));
    console.log(width,n,'ok');
  }
  console.log(pairs,'program/input pairs');
} finally { rmSync(dir,{recursive:true,force:true}); }
