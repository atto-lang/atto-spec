// Linux x86-64. node forge-rir2.test.mjs JS_ROOT FORGE_ROOT
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

assert.equal(process.platform,'linux');
assert.equal(process.arch,'x64');
const {lowerRir2}=await import(pathToFileURL(resolve(process.argv[2],'src/rir2-core.mjs')));
const emitter=resolve(process.argv[3],'experiments/rir2.cpp');
const local=name=>fileURLToPath(new URL(name,import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'forge-rir2-'));
const file=name=>join(dir,name);
const two=n=>String(n).padStart(2,'0');

function run(cmd,args,input,status=0) {
  const result=spawnSync(cmd,args,{cwd:dir,input,timeout:30000,maxBuffer:2**21});
  assert.equal(result.status,status,cmd+' '+String(result.error??result.stderr));
  return result.stdout;
}

function checkedOffset(path) {
  const answer=run('./check',['src.rir',path]).toString();
  assert.match(answer,/^[1-9][0-9]*\n$/);
  return Number(answer);
}

function link(src,negative) {
  writeFileSync(file('src.rir'),src);
  const code=run('./emit',[],src);
  writeFileSync(file('code.bin'),code);
  const offset=checkedOffset('code.bin');
  assert.ok(offset<code.length);
  if (negative) {
    for (const k of [0,offset-1,offset,code.length-1]) {
      const mutated=Buffer.from(code);
      mutated[k]^=1;
      writeFileSync(file('bad.bin'),mutated);
      run('./check',['src.rir','bad.bin'],undefined,1);
    }
    for(const bad of [code.subarray(0,-1),Buffer.concat([code,Buffer.of(0)])]) {
      writeFileSync(file('bad.bin'),bad);
      run('./check',['src.rir','bad.bin'],undefined,1);
    }
  }
  // The assembler sees fixed local filenames and two validated integer sizes.
  writeFileSync(file('wrap.s'),`.section .rir2,"ax",@progbits
.globl forward,inverse
forward:
.incbin "code.bin",0,${offset}
inverse:
.incbin "code.bin",${offset},${code.length-offset}
.section .note.GNU-stack,"",@progbits
`);
  run('gcc',['driver.o','wrap.s','-o','test']);
  run('objcopy',['-O','binary','-j','.rir2','test','linked.bin']);
  assert.deepEqual(readFileSync(file('linked.bin')),code);
  assert.equal(checkedOffset('linked.bin'),offset);
}

function pack(words,size) {
  const out=Buffer.alloc(words.length*size);
  words.forEach((v,i)=>{
    if(size===8) out.writeBigUInt64LE(v,i*size);
    else out.writeUIntLE(Number(v),i*size,size);
  });
  return out;
}

async function compare(width,n) {
  const size=width/8, mask=(1n<<BigInt(width))-1n;
  const rows=Array.from({length:n===16?256:4*n+1},(_,i)=>{
    const d=Math.floor(i/4)%n;
    return ['asxw'[i%4],d,(d+1+i%(n-1))%n];
  });
  const src=Buffer.from('RIR2 '+two(width)+' '+two(n)+'\n'+
      rows.map(([op,d,s])=>op+two(d)+two(s)+'\n').join(''));
  link(src,n===2);
  const js=file(width+'-'+n+'.mjs');
  const {module,certificate}=lowerRir2(src);
  writeFileSync(js,module);
  writeFileSync(file('inv'),certificate);
  run('./check-js',['src.rir','inv',js]);
  const {forward,inverse}=await import(pathToFileURL(js));
  const inputs=[], expected=[];
  const edge=[0n,1n,mask,mask-1n,mask>>1n,(mask>>1n)+1n];
  for(let k=0;k<128;k++) {
    const init=Array.from({length:n},(_,i)=>k<edge.length?edge[k]:
      k<12?edge[(i+k)%edge.length]:(BigInt(n*k+i)*0x517cc1b727220a95n)&mask);
    inputs.push(pack(init,size));
    const oracle=init.slice();
    for(const [op,d,s] of rows) {
      const a=oracle[d], b=oracle[s];
      if(op==='w') [oracle[d],oracle[s]]=[b,a];
      else oracle[d]=(op==='x'?a^b:op==='a'?a+b:a-b)&mask;
    }
    const v=new BigUint64Array(init);
    for(const [i,step] of [forward,inverse,inverse,forward].entries()) {
      step(v);
      if(i===0) assert.deepEqual([...v],oracle);
      if(i%2) assert.deepEqual([...v],init);
      expected.push(pack(v,size));
    }
  }
  const actual=run('./test',[String(n*size)],Buffer.concat(inputs));
  assert.ok(actual.equals(Buffer.concat(expected)),'Forge mismatch '+width+' bits, '+n+' slots');
}

try {
  const flags=['-O2','-Wall','-Wextra','-Werror'];
  run('g++',['-std=c++20',...flags,emitter,'-o','emit']);
  run('gcc',['-std=c11',...flags,local('check-forge.c'),'-o','check']);
  run('gcc',['-std=c11',...flags,local('check-rir2.c'),'-o','check-js']);
  run('gcc',['-std=c11',...flags,'-c',local('packed-driver.c'),'-o','driver.o']);
  for(const width of [8,16,32,64]) {
    for(let n=2;n<=16;n++) await compare(width,n);
    console.log(width,'bits, 2 through 16 slots passed');
  }
  console.log('7680 Forge / JS program-input pairs, 24 invalid code cases');
} finally { rmSync(dir,{recursive:true,force:true}); }
