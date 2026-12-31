// Generate the reference from the JS mailbox and compiled guest transition.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [, , root, output, wasmChecker] = process.argv;
const load = name => import(pathToFileURL(resolve(root, 'src', name)));
const {compile_reversible_counter} = await load('transpile-worker.mjs');
const {createCounter} = await load('reversible-counter-host.mjs');
const source = readFileSync(resolve(root, 'tests/reversible-counter.atto'), 'utf8');
const artifact = compile_reversible_counter(source);
assert.equal(artifact.rir, 'RIR2 64 02\na0001\nx0001\n');
async function checkedWasm() {
  const {execFileSync} = await import('node:child_process');
  const {emitWasm2} = await load('rir2-wasm.mjs');
  const bytes = emitWasm2(Buffer.from(artifact.rir));
  // Check the actual binary against the independently fixed counter program.
  const rir = output + '.rir', binary = output + '.wasm';
  writeFileSync(rir, artifact.rir, {flag:'wx'});
  writeFileSync(binary, bytes, {flag:'wx'});
  execFileSync(wasmChecker, [rir, binary]);
  const {instance} = await WebAssembly.instantiate(bytes);
  const adapt = fn => slots => slots.set(fn(slots[0], slots[1]));
  return {forward: adapt(instance.exports.forward), inverse: adapt(instance.exports.inverse)};
}
const module = wasmChecker ? await checkedWasm() : await import('data:text/javascript;base64,' + Buffer.from(artifact.module).toString('base64'));
const count = 1_000_000, capacity = 32;
const trace = Buffer.alloc(count * 16);
let offset = 0;

function deliver(lane, reverse) {
  for (let base = 0; base < count; base += capacity) {
    for (let j = 0; j < capacity; ++j) {
      const i = reverse ? count - base - j : base + j + 1;
      const x = BigInt.asUintN(64, BigInt(i) * 0x9e3779b97f4a7c15n);
      lane.send(BigInt.asIntN(64, (x << 17n) | (x >> 47n)));
    }
    for (let j = 0; j < capacity; ++j) {
      assert.equal(lane.dispatch(), true);
      offset = trace.writeBigInt64LE(lane.snapshot().value, offset);
    }
  }
  assert.equal(lane.snapshot().bytes, 0);
  assert.equal(lane.snapshot().delivered, count);
}
const live = createCounter(module, capacity);
deliver(live, false);
const checkpoint = live.snapshot();
assert.equal(checkpoint.value, 769974851575993129n);
const branch = live.forkRecovery();
deliver(branch, true);
assert.equal(branch.snapshot().remaining, 0);
assert.equal(branch.snapshot().value, 1n);
assert.deepEqual(live.snapshot(), checkpoint);
assert.equal(offset, trace.length);
writeFileSync(output, trace, {flag: 'wx'});
