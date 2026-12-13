// Standalone Wasm target execution, not Atto source lowering or guest certification.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const module = new WebAssembly.Module(readFileSync(process.argv[2]));
assert.deepEqual(WebAssembly.Module.imports(module),[]);
const {cycle_dead} = new WebAssembly.Instance(module).exports;
assert.equal(typeof cycle_dead,'function');
const decisions = new Uint8Array(512*8*8*8);let n=0;
for(let enc=0;enc<512;enc++)for(let r=0;r<8;r++)for(let p=0;p<8;p++)for(let c=0;c<8;c++){
  const d=cycle_dead(enc,r,p,c);assert.ok(d>=0&&d<=7);assert.equal(d&~c,0);assert.equal(d&(r|p),0);decisions[n++]=d;
}
for(const args of [[512,0,0,0],[-1,0,0,0],[0,8,0,0],[0,0,8,0],[0,0,0,8]])assert.equal(cycle_dead(...args),255);
assert.equal(n,decisions.length);
const digest=createHash('sha256').update(decisions).digest('hex');
assert.equal(digest,'9678f7b54474809eead0e253cf7481176cea2349ec92453b42a3f8aa42f66be6');
console.log(`WASM_HOST_REFERENCE_ONLY cases=${n} sha256=${digest} invalid=5`);
