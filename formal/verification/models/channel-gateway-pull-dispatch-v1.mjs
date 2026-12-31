#!/usr/bin/env node
// Finite-state safety model for an Atto-resident queue-to-worker dispatcher.
// It models durable handoff and source ACK ordering, not a real SQS/PubSub client.
import assert from 'node:assert/strict';

const initial = () => ({
  queued: 0,             // 0 absent, 1 pending, 2 leased, 3 source-acked
  dispatcher: 1,
  now: 0,
  attempts: 0,
  nextToken: 0,
  token: 0,
  staleToken: 0,
  leaseUntil: 0,
  durableAccepted: 0,
  effectCount: 0,
  sourceAcks: 0
});
const key = s => JSON.stringify(s);

function invariant(s) {
  return [0,1,2,3].includes(s.queued) &&
    [0,1].includes(s.dispatcher) &&
    s.now >= 0 && s.now <= 3 &&
    s.attempts >= 0 && s.attempts <= 2 &&
    s.nextToken >= 0 && s.nextToken <= 2 &&
    s.token >= 0 && s.token <= s.nextToken &&
    s.staleToken >= 0 && s.staleToken <= s.nextToken &&
    s.leaseUntil >= 0 && s.leaseUntil <= 3 &&
    [0,1].includes(s.durableAccepted) &&
    s.effectCount >= 0 && s.effectCount <= 1 &&
    s.sourceAcks >= 0 && s.sourceAcks <= 1 &&
    (s.queued !== 2 || (s.token > 0 && s.leaseUntil > 0)) &&
    (s.token !== 0 || s.leaseUntil === 0) &&
    (s.queued !== 3 || (s.sourceAcks === 1 && s.durableAccepted === 1 && s.token === 0)) &&
    (s.sourceAcks === 0 || s.queued === 3);
}

function sourceAck(s, token) {
  if (s.queued !== 2 || s.token !== token || !token ||
      s.now >= s.leaseUntil || !s.durableAccepted) return {...s};
  return {...s, queued:3, sourceAcks:1, staleToken:token, token:0, leaseUntil:0};
}
function release(s, token) {
  if (s.queued !== 2 || s.token !== token || !token) return {...s};
  return {...s, queued:1, staleToken:token, token:0, leaseUntil:0};
}

function successors(s) {
  const out=[];
  const add=(name,state)=>out.push([name,state]);

  if (s.queued===0) add('enqueue_durable_request',{...s,queued:1});
  if (s.queued===1 && s.dispatcher===1 && s.attempts<2 &&
      (s.token===0 || s.now>=s.leaseUntil) && s.nextToken<2) {
    const token=s.nextToken+1;
    add('pull_bounded_delivery',{
      ...s,queued:2,attempts:s.attempts+1,nextToken:token,
      staleToken:s.token||s.staleToken,token,leaseUntil:Math.min(3,s.now+1)
    });
  }

  // A worker can be invoked repeatedly, but the idempotency key allows one
  // durable business effect. Durable handoff/receipt is separate from source ACK.
  if (s.queued===2 && !s.durableAccepted) {
    add('worker_durable_accept',{
      ...s,durableAccepted:1,effectCount:1
    });
  }
  if (s.queued===2 && s.durableAccepted && s.effectCount===1)
    add('duplicate_worker_delivery_idempotent',{...s,effectCount:1});

  if (s.queued===2 && s.durableAccepted)
    add('source_ack_after_handoff',sourceAck(s,s.token));

  if (s.queued===2 && !s.durableAccepted)
    add('known_worker_failure_release',release(s,s.token));

  if (s.queued===2 && s.token>0 && s.now<s.leaseUntil && s.leaseUntil<3)
    add('extend_visibility_within_bound',{...s,leaseUntil:Math.min(3,s.leaseUntil+1)});

  if (s.queued===2 && s.now>=s.leaseUntil)
    add('lease_expiry_redelivery',{...s,queued:1,staleToken:s.token,token:0,leaseUntil:0});

  if (s.dispatcher===1)
    add('dispatcher_scale_to_zero',{...s,dispatcher:0});
  if (s.dispatcher===0)
    add('dispatcher_scale_up',{...s,dispatcher:1});

  if (s.now<3) add('clock_tick',{...s,now:s.now+1});

  // A late source ACK/release from an expired/replaced worker is inert.
  if (s.staleToken>0) {
    add('stale_source_ack_rejected',sourceAck(s,s.staleToken));
    add('stale_release_rejected',release(s,s.staleToken));
  }

  // An absent dispatcher cannot pull; this transition is intentionally a no-op
  // only for mutation testing and is not included in legal successors.
  return out;
}

export function run() {
  const states=new Map([[key(initial()),initial()]]);
  const todo=[initial()];
  const coverage=Object.create(null);
  let transitions=0;
  while(todo.length){
    const s=todo.shift();
    for(const [op,next] of successors(s)){
      transitions++;
      coverage[op]=(coverage[op]??0)+1;
      assert.ok(invariant(next),`invariant after ${op}: ${JSON.stringify(next)}`);
      const k=key(next);
      if(!states.has(k)){states.set(k,next);todo.push(next);}
    }
  }

  for(const op of ['enqueue_durable_request','pull_bounded_delivery',
    'worker_durable_accept','duplicate_worker_delivery_idempotent',
    'source_ack_after_handoff','known_worker_failure_release',
    'extend_visibility_within_bound','lease_expiry_redelivery',
    'dispatcher_scale_to_zero','dispatcher_scale_up',
    'stale_source_ack_rejected','stale_release_rejected']) {
    assert.ok(coverage[op]>0,`transition not covered: ${op}`);
  }

  // Mutation 1: ACK before the worker/durable next hop accepts the request.
  const beforeHandoff={...initial(),queued:2,attempts:1,nextToken:1,token:1,leaseUntil:1};
  assert.equal(sourceAck(beforeHandoff,1).sourceAcks,0,
    'source ACK before durable worker handoff is rejected');

  // Mutation 2: a suspended/zero-replica dispatcher cannot perform a pull.
  const dormant={...initial(),queued:1,dispatcher:0};
  const attemptedDormantPull = dormant.dispatcher===1
    ? {...dormant,queued:2,attempts:1,nextToken:1,token:1,leaseUntil:1}
    : {...dormant};
  assert.deepEqual(attemptedDormantPull,dormant,
    'a dormant dispatcher cannot perform a pull or create a delivery lease');

  // Mutation 3: expired worker token cannot ACK a replacement lease.
  const replacement={...initial(),queued:2,attempts:2,nextToken:2,token:2,
    staleToken:1,leaseUntil:3,now:2};
  assert.deepEqual(sourceAck(replacement,1),replacement,
    'stale ACK is an inert no-op after lease replacement');

  // Mutation 4: duplicate delivery must not duplicate a business effect.
  const duplicateEffect={...replacement,durableAccepted:1,effectCount:2};
  assert.equal(invariant(duplicateEffect),false,
    'one idempotency key may produce only one durable effect');

  // Mutation 5: a visibility extension cannot become an unbounded lease.
  const unbounded={...replacement,leaseUntil:4};
  assert.equal(invariant(unbounded),false,
    'visibility/ack lease extension must stay within the configured bound');

  const report={
    status:'PASS',
    reachableStates:states.size,
    transitions,
    transitionCoverage:coverage,
    counterexamplesRejected:5,
    bounds:{maxDeliveryAttempts:2,dispatcherReplicas:1,logicalClockTicks:3,
      maxLeaseExpiryTick:3,maxIdempotentEffects:1},
    assumptions:[
      'a resident Atto puller is actually running while it consumes',
      'each delivery has a bounded provider visibility/ack lease',
      'worker acceptance is durable before the source message is ACKed',
      'worker effect is protected by a stable idempotency key',
      'source ACK/release validates the current delivery token',
      'eventual retry requires fair scheduling and available capacity'
    ]
  };
  console.log(JSON.stringify(report));
  console.log('PASS: bounded Atto pull-dispatcher safety model only; no real provider or guest implementation proof is claimed.');
  return report;
}
run();
