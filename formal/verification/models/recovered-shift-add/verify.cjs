'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const buf=fs.readFileSync('vectors.bin');assert.equal(buf.length%26,0);
for(const path of process.argv.slice(2)){
  const mod=new WebAssembly.Module(fs.readFileSync(path));assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  const {status,value}=new WebAssembly.Instance(mod).exports;
  for(let i=0;i<buf.length;i+=26){const op=buf[i],a=buf.readBigInt64LE(i+1),b=buf.readBigInt64LE(i+9),ok=buf[i+17],v=buf.readBigInt64LE(i+18);if(status(op,a,b)!==ok||value(op,a,b)!==v)throw Error(`mismatch ${i/26} ${op} ${a} ${b}`);}
  console.log(`${path}: cases=${buf.length/26} mismatches=0 imports=0`);
}
