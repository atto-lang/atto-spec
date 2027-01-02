// Host-only candidate trace contract; no runtime adapter is implied.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

// Prefix verification intentionally permits outstanding ownership.
export function verifyTrace(trace) {
  return replayTrace(trace, false);
}

// Completion is opt-in: every declared payload must be explicitly disposed.
// This validates supplied observations, not their provenance or completeness.
export function verifyCompleteTrace(trace) {
  return replayTrace(trace, true);
}

function denseArray(value) {
  if (!Array.isArray(value)) return false;
  for (let i = 0; i < value.length; i++)
    if (!Object.hasOwn(value, i)) return false;
  return true;
}

function replayTrace({capacity, payloads, events}, complete) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 1024 ||
      !Array.isArray(payloads) || payloads.length > 1024 || !denseArray(payloads) ||
      payloads.some(x => !Number.isSafeInteger(x) || x < 0) ||
      new Set(payloads).size !== payloads.length ||
      !Array.isArray(events) || events.length > 100000 || !denseArray(events)) throw Error('invalid trace bounds');
  const owner = new Map(payloads.map(x => [x, 'sender']));
  const cancelled = new Set(), queue = [], sent = [], received = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e || e.seq !== i || !owner.has(e.id) || !Array.isArray(e.queue) || e.queue.length > capacity || !denseArray(e.queue)) throw Error(`invalid event ${i}`);
    const old = owner.get(e.id);
    let ok = false;
    switch (e.op) {
      case 'send':
        if (old === 'sender' && !cancelled.has(e.id) && queue.length < capacity) {
          queue.push(e.id); sent.push(e.id); owner.set(e.id, 'queue'); ok = true;
        } break;
      case 'receive':
        if (queue.length && queue[0] === e.id) {
          queue.shift(); received.push(e.id); owner.set(e.id, 'receiver'); ok = true;
        } break;
      case 'cancel': cancelled.add(e.id); ok = true; break;
      case 'drop': if (old === 'receiver') {owner.set(e.id, 'disposed'); ok = true;} break;
      case 'abandon': if (old === 'sender' && cancelled.has(e.id)) {owner.set(e.id, 'disposed'); ok = true;} break;
      default: throw Error(`unknown operation ${i}`);
    }
    if (e.ok !== ok || e.owner !== owner.get(e.id) || e.cancelled !== cancelled.has(e.id) ||
        e.queue.length !== queue.length || e.queue.some((v,j) => v !== queue[j])) throw Error(`trace mismatch ${i}`);
  }
  assert.deepEqual(sent, [...received, ...queue]);
  if (complete && (queue.length || [...owner.values()].some(x => x !== 'disposed'))) {
    throw Error('incomplete ownership settlement');
  }
  return {events: events.length, sent: sent.length, received: received.length, queued: queue.length};
}

export function selfTest() {
  const fixture = {capacity:1,payloads:[0,1,2],events:[
    {seq:0,id:0,op:'send',ok:true,owner:'queue',cancelled:false,queue:[0]},
    {seq:1,id:1,op:'send',ok:false,owner:'sender',cancelled:false,queue:[0]},
    {seq:2,id:0,op:'cancel',ok:true,owner:'queue',cancelled:true,queue:[0]},
    {seq:3,id:1,op:'receive',ok:false,owner:'sender',cancelled:false,queue:[0]},
    {seq:4,id:0,op:'receive',ok:true,owner:'receiver',cancelled:true,queue:[]},
    {seq:5,id:0,op:'drop',ok:true,owner:'disposed',cancelled:true,queue:[]},
    {seq:6,id:0,op:'send',ok:false,owner:'disposed',cancelled:true,queue:[]},
    {seq:7,id:1,op:'send',ok:true,owner:'queue',cancelled:false,queue:[1]},
    {seq:8,id:2,op:'cancel',ok:true,owner:'sender',cancelled:true,queue:[1]},
    {seq:9,id:2,op:'abandon',ok:true,owner:'disposed',cancelled:true,queue:[1]},
    {seq:10,id:1,op:'receive',ok:true,owner:'receiver',cancelled:false,queue:[]}
  ]};
  assert.deepEqual(verifyTrace(fixture),{events:11,sent:2,received:2,queued:0});
  let controls = 0;
  const reject = change => {const f=structuredClone(fixture); change(f); assert.throws(()=>verifyTrace(f)); controls++;};
  reject(f=>f.events[1].owner='disposed');
  reject(f=>f.events[1].ok=true);
  reject(f=>f.events[2].owner='sender');
  reject(f=>f.events[2].queue=[]);
  reject(f=>f.events[3].ok=true);
  reject(f=>f.events[6].owner='sender');
  reject(f=>f.events[7].queue=[0]);
  reject(f=>f.events[9].owner='sender');
  reject(f=>f.events[10].seq=9);
  reject(f=>f.events[10].id=99);
  reject(f=>f.events[10].op='unknown');
  reject(f=>f.payloads=[0,0]);
  reject(f=>f.capacity=0);
  reject(f=>{delete f.events[0].queue[0];});
  reject(f=>{delete f.payloads[1];});
  reject(f=>{delete f.events[1];});
  // A normal prefix may legitimately leave a receiver or sender obligation.
  assert.throws(()=>verifyCompleteTrace(fixture), /incomplete ownership settlement/);
  const completed = structuredClone(fixture);
  completed.events.push({seq:11,id:1,op:'drop',ok:true,owner:'disposed',cancelled:false,queue:[]});
  assert.deepEqual(verifyCompleteTrace(completed), {events:12,sent:2,received:2,queued:0});
  let rejectedPrefixes = 0;
  for (let length = 0; length < completed.events.length; length++) {
    const prefix = {...completed,events:completed.events.slice(0,length)};
    verifyTrace(prefix);
    assert.throws(()=>verifyCompleteTrace(prefix), /incomplete ownership settlement/);
    rejectedPrefixes++;
  }
  const onlyCancelled = {capacity:1,payloads:[0],events:[
    {seq:0,id:0,op:'cancel',ok:true,owner:'sender',cancelled:true,queue:[]}
  ]};
  assert.throws(()=>verifyCompleteTrace(onlyCancelled), /incomplete ownership settlement/);
  onlyCancelled.events.push({seq:1,id:0,op:'abandon',ok:true,owner:'disposed',cancelled:true,queue:[]});
  verifyCompleteTrace(onlyCancelled);
  return {positiveEvents:11,negativeControls:controls,completeEvents:12,rejectedPrefixes};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(selfTest()));
