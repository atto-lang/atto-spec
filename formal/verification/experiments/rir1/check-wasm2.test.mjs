// node check-wasm2.test.mjs /path/to/atto-source.js
// Use a WebAssembly-capable Node process. Validate each module before loading.
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const {emitWasm2}=await import(pathToFileURL(resolve(process.argv[2],'src/rir2-wasm.mjs')));
const checker=fileURLToPath(new URL('check-wasm2.c',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'check-wasm2-'));
const exe=join(dir,'check'),src=join(dir,'test.rir'),bin=join(dir,'test.wasm');
let accepted=0,rejected=0,vectors=0;
const pair=x=>String(x).padStart(2,'0');
function run(cmd,args,status) {
  const r=spawnSync(cmd,args,{timeout:60000,encoding:'utf8'});
  assert.equal(r.status,status,r.error?.message || r.stderr || cmd);
  assert.equal(r.stderr,'');
  assert.equal(r.stdout,'');
}
function verify(source,module,status) {
  writeFileSync(src,source);
  writeFileSync(bin,module);
  run(exe,[src,bin],status);
  if(status) rejected++; else accepted++;
}
function oracle(rows,input,limit) {
  const r=input.slice();
  for(const [op,d,s] of rows) {
    if(op==='a') r[d]=(r[d]+r[s])%limit;
    if(op==='s') r[d]=(r[d]+limit-r[s])%limit;
    if(op==='x') r[d]^=r[s];
    if(op==='w') [r[d],r[s]]=[r[s],r[d]];
  }
  return r;
}
try {
  run('gcc',['-std=c11','-Wall','-Wextra','-Werror','-O2','-fsanitize=undefined',
             '-fno-sanitize-recover=all',checker,'-o',exe],0);
  run(exe,[],2);
  run(exe,[src,bin],2);
  for(const width of [8,16,32,64]) for(let slots=2;slots<=16;slots++) {
    const rows=[];
    for(let i=0;i<slots;i++)
      for(const op of 'asxw') rows.push([op,i,(i+1)%slots]);
    if(slots===16) while(rows.length<256) rows.push(['a',15,0]);
    const source='RIR2 '+pair(width)+' '+pair(slots)+'\n'+
      rows.map(([op,d,s])=>op+pair(d)+pair(s)+'\n').join('');
    const image=Uint8Array.from(emitWasm2(Buffer.from(source)));
    verify(source,image,0);
    const {instance}=await WebAssembly.instantiate(image);
    const {forward,inverse}=instance.exports;
    const limit=1n<<BigInt(width);
    const call=(f,v)=>f(...v).map(x=>BigInt.asUintN(64,x));
    for(let k=0;k<16;k++) {
      const x=Array.from({length:slots},(_,i)=>
        [0n,1n,limit-1n,limit/2n,BigInt((i+1)*(k+1))%limit][(i+k)%5]);
      const y=call(forward,x), z=call(inverse,x);
      assert.deepEqual(y,oracle(rows,x,limit));
      assert.deepEqual(call(inverse,y),x);
      assert.deepEqual(oracle(rows,z,limit),x);
      assert.deepEqual(call(forward,z),x);
      vectors++;
    }
    if(slots===2) {
      verify(source,image.slice(0,-1),1);
      verify(source,Buffer.concat([image,Buffer.from([0,1,0])]),1);
      verify(source,emitWasm2(Buffer.from(source.replace('a0001','s0001'))),1);
      for(let i=0;i<image.length;i+=(width===8?1:13)) {
        const corrupt=image.slice();
        corrupt[i]^=1;
        verify(source,corrupt,1);
      }
    }
  }
  const base='RIR2 32 02\n';
  const one=emitWasm2(Buffer.from(base+'x0001\n'));
  for(const bad of ['', 'x0000\n','x0200\n','x0002\n','x00+1\n','x0001\r\n',
      'x0001','x0001\n\0','z0001\n','x0001\n'.repeat(257)]) verify(base+bad,one,1);
  for(const bad of ['07 02','32 17','32 01','32 0:','32 2']) verify('RIR2 '+bad+'\nx0001\n',one,1);
  console.log({accepted,rejected,vectors,operational:2});
} finally {rmSync(dir,{recursive:true,force:true});}
