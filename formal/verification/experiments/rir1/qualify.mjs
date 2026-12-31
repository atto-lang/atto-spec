import {x86Lane} from './x86.mjs';
// Host-only differential qualification. Run with two local checkouts.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const js=resolve(process.argv[2],'src/rir1.mjs');
const cpp=resolve(process.argv[3],'experiments/rir1.cpp');
const {lowerRir1}=await import(pathToFileURL(js));
const {emitWasm}=await import(pathToFileURL(resolve(process.argv[2],'src/rir1-wasm.mjs')));
const dir=mkdtempSync(join(tmpdir(),'rir1-'));
const flags=['-O2','-Wall','-Wextra','-Werror','-fsanitize=undefined','-fno-sanitize-recover=all'];
function run(cmd,args,input,status=0) {
  const r=spawnSync(cmd,args,{input,encoding:'utf8',maxBuffer:16000000});
  assert.equal(r.status,status,cmd+': '+(r.error??r.stderr));
  if(status!==0) {
    // A sanitizer abort may also exit 1. It is never an expected rejection.
    assert.equal(r.stderr,'');
    assert.equal(r.stdout,'');
  }
  return r.stdout;
}
const check=join(dir,'check'), emit=join(dir,'emit'), exe=join(dir,'run');
const modulus=2n**64n;
function reference(rows,state) {
  const v=state.slice();
  for(const [op,d,s] of rows) {
    const a=v[d], b=v[s];
    if(op==='w') [v[d],v[s]]=[b,a];
    if(op==='a') v[d]=(a+b)%modulus;
    if(op==='s') v[d]=(a+modulus-b)%modulus;
    if(op==='x') v[d]=a^b;
  }
  return v;
}
const all=[];
for(const op of 'asxw') for(let i=0;i<4;i++) for(let j=0;j<4;j++)
  if(i!==j) all.push(op+i+j);
let seed=703n;
function next() { seed=(seed*6364136223846793005n+1n)%modulus; return seed; }
const fixture=readFileSync('step.rir');
assert.deepEqual(fixture,Buffer.from('RIR1\na01\ns20\nx32\nw03\n'));
const sample=fixture.toString().split('\n').slice(1,-1);
const programs=[sample,['a01','s12'],all,Array.from({length:256},()=>all[Number(next()%48n)])];
const inputs=[];
for(const a of [0n,1n,modulus-1n,modulus/2n]) for(let i=0n;i<256n;i++)
  inputs.push([a,i,next(),next()]);
let rejected=0;
try {
  run('gcc',['-std=c11',...flags,'check.c','-o',check]);
  const wasmCheck=join(dir,'check-wasm');
  run('gcc',['-std=c11',...flags,'check-wasm.c','-o',wasmCheck]);
  let wasmRejected=0;
  run('g++',['-std=c++17',...flags,cpp,'-o',emit]);
  const checkNative=process.argv.includes('--x86-64') ? x86Lane(dir,run,flags,emit) : null;
  for(const bad of ['','a11\n','s03','x04\n','w33\n','a01\n'.repeat(257),'\0'+'01\n']) {
    const src='RIR1\n'+bad;
    assert.throws(()=>lowerRir1(Buffer.from(src)));
    assert.equal(run(emit,[],src,1),'');
  }
  for(const [id,rows] of programs.entries()) {
    const src='RIR1\n'+rows.join('\n')+'\n';
    const {module,certificate}=lowerRir1(Buffer.from(src));
    const artifacts=[src,certificate,run(emit,[],src),module];
    const paths=['rir','inv','c','mjs'].map(ext=>join(dir,id+'.'+ext));
    artifacts.forEach((a,i)=>writeFileSync(paths[i],a));
    run(check,paths);
    if(id===0) {
      for(const [i,a] of artifacts.entries()) {
        const mutations=['',a.slice(0,-1),a+'\0',a+'\n'];
        for(let j=0;j<a.length;j++) mutations.push(a.slice(0,j)+'!'+a.slice(j+1));
        for(const m of mutations) {
          writeFileSync(paths[i],m);
          run(check,paths,undefined,1);
          rejected++;
        }
        writeFileSync(paths[i],a);
      }
      // Check the kernel independently of the emitters' rejection paths.
      // Forge mutually consistent source, proof and renderings. Validation
      // must fail on the actual grammar/domain checks, not byte disagreement.
      const one='RIR1\nx01\n';
      const single=lowerRir1(Buffer.from(one));
      const bundle=[one,single.certificate,run(emit,[],one),single.module];
      function validate(candidate,status) {
        candidate.forEach((a,i)=>writeFileSync(paths[i],a));
        run(check,paths,undefined,status);
        if(status===1) rejected++;
      }
      validate(bundle,0);
      for(const size of [0,256,257]) {
        validate(bundle.map(a=>a.replace(/^.*(?:x01|\^).*\n/gm,line=>line.repeat(size))),
                 size===256 ? 0 : 1);
      }
      for(const [d,s] of [[0,0],[0,4],[4,1],[3,3]]) {
        validate(bundle.map(a=>a.replaceAll('x01','x'+d+s)
          .replaceAll('[0]','['+d+']').replaceAll('[1]','['+s+']')),1);
      }
      // These must report operational failure rather than invalid proofs.
      run(check,paths.slice(1),undefined,2);
      run(check,[join(dir,'absent'),...paths.slice(1)],undefined,2);
      artifacts.forEach((a,i)=>writeFileSync(paths[i],a));
      // Both directions are still exact inverses, but of the wrong program.
      const other=src.replace('a01','s01');
      const alt=lowerRir1(Buffer.from(other));
      [alt.certificate,run(emit,[],other),alt.module].forEach((a,i)=>writeFileSync(paths[i+1],a));
      run(check,paths,undefined,1);
      rejected++;
      artifacts.forEach((a,i)=>writeFileSync(paths[i],a));
    }
    run(check,paths);
    run('gcc',['-std=c11',...flags,'driver.c',paths[2],'-o',exe]);
    const wasm=join(dir,'step.wasm');
    const binary=emitWasm(Buffer.from(src));
    const verifyBinary=(bytes,status)=>{
      writeFileSync(wasm,bytes);
      run(wasmCheck,[paths[0],wasm],undefined,status);
      if(status) wasmRejected++;
    };
    if(id===0) {
      for(let j=0;j<binary.length;j++) {
        const corrupt=binary.slice();
        corrupt[j]^=1;
        verifyBinary(corrupt,1);
      }
      verifyBinary(binary.slice(0,-1),1);
      verifyBinary(Buffer.concat([binary,Buffer.from([0,1,0])]),1);
      verifyBinary(emitWasm(Buffer.from(src.replace('a01','s01'))),1);
    }
    verifyBinary(binary,0);
    if(id===0) {
      for(const bad of ['-1\n','+1\n','00\n','18446744073709551616\n','1 2\n','1\0\n','3']) {
        run(exe,[],'0 1 2 '+bad,1);
        run(process.execPath,['wasm-driver.mjs',wasm],'0 1 2 '+bad,1);
      }
    }
    const {forward,inverse}=await import(pathToFileURL(paths[3]));
    const out=run(exe,[],inputs.map(v=>v.join(' ')+'\n').join('')).trim().split('\n');
    assert.equal(out.length,4*inputs.length);
    const wasmOut=run(process.execPath,['wasm-driver.mjs',wasm],inputs.map(v=>v.join(' ')+'\n').join('')).trim().split('\n');
    assert.deepEqual(wasmOut,out);
    if(checkNative) checkNative(id,paths[0],src,inputs.map(v=>v.join(' ')+'\n').join(''),out);
    console.log('Wasm SHA-256',createHash('sha256').update(binary).digest('hex'));
    for(const [i,start] of inputs.entries()) {
      const v=new BigUint64Array(start);
      forward(v);
      assert.deepEqual([...v],reference(rows,start));
      assert.equal(v.join(' '),out[4*i]);
      inverse(v);
      assert.deepEqual([...v],start);
      assert.equal(v.join(' '),out[4*i+1]);
      inverse(v);
      assert.deepEqual(reference(rows,[...v]),start);
      assert.equal(v.join(' '),out[4*i+2]);
      forward(v);
      assert.deepEqual([...v],start);
      assert.equal(v.join(' '),out[4*i+3]);
    }
    const v=new BigUint64Array(inputs[0]);
    for(let i=0;i<10000;i++) forward(v);
    for(let i=0;i<10000;i++) inverse(v);
    assert.deepEqual([...v],inputs[0]);
    console.log(rows.length,'steps',inputs.length,'vectors',artifacts.map(a=>createHash('sha256').update(a).digest('hex')));
  }
  console.log(wasmRejected,'negative Wasm cases');
  console.log(rejected,'negative validator cases');
} finally { rmSync(dir,{recursive:true,force:true}); }
