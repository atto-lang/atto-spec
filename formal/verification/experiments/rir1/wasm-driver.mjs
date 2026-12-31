// Run only after check-wasm accepts the private test artifact.
// WebAssembly is unavailable in the --jitless parent process.
import {readFileSync} from 'node:fs';
const {instance}=await WebAssembly.instantiate(readFileSync(process.argv[2]));
const {forward,inverse}=instance.exports;
const result=[];
const input=readFileSync(0,'latin1');
if (!input.endsWith('\n')) process.exit(1);
for(const line of input.slice(0,-1).split('\n')) {
  const fields=line.split(' ');
  if(fields.length!==4 || fields.some(x=>!/^(0|[1-9][0-9]{0,19})$/.test(x))) process.exit(1);
  let v=fields.map(BigInt);
  if(v.some(x=>x>0xffffffffffffffffn)) process.exit(1);
  for(const step of [forward,inverse,inverse,forward]) {
    v=step(...v);
    result.push(v.map(x=>BigInt.asUintN(64,x)).join(' '));
  }
}
process.stdout.write(result.join('\n')+'\n');
