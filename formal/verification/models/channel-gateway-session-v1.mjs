#!/usr/bin/env node
// Finite-state safety model for a long-lived session/channel/worker gateway.
// This models protocol ownership only; it is not a TCP stack or cloud provider.
import assert from 'node:assert/strict';

const initial = () => ({
  connected: 0,
  epoch: 0,
  inboundCredit: 1,
  outboundCredit: 1,
  admittedWithoutCredit: 0,
  writer: 0,
  writeResult: 0,
  durableAccepted: 0,
  clientAccepted: 0,
  requestEpoch: 0,
  effectCount: 0,
  resultReady: 0,
  resultEpoch: 0,
  delivered: 0
});
const key = s => JSON.stringify(s);

function invariant(s) {
  return (s.connected === 0 || s.connected === 1) &&
    s.epoch >= 0 && s.epoch <= 2 &&
    s.inboundCredit >= 0 && s.inboundCredit <= 1 &&
    s.admittedWithoutCredit === 0 &&
    s.outboundCredit >= 0 && s.outboundCredit <= 1 &&
    s.writer >= 0 && s.writer <= 1 &&
    (!s.writeResult || (s.writer === 1 && s.connected === 1 && s.resultEpoch === s.epoch)) &&
    (!s.durableAccepted || s.requestEpoch > 0) &&
    (!s.clientAccepted || s.durableAccepted === 1) &&
    s.effectCount >= 0 && s.effectCount <= 1 &&
    (!s.resultReady || s.effectCount === 1) &&
    (!s.resultReady || s.resultEpoch === s.requestEpoch) &&
    (!s.delivered || (s.connected === 1 && s.resultEpoch === s.epoch &&
                       s.writer === 0 && s.outboundCredit === 1));
}

function successors(s) {
  const out = [];
  const add = (name, state) => out.push([name, state]);

  if (!s.connected && s.epoch < 2) {
    const epoch = s.epoch + 1;
    add('connect_or_reconnect', { ...s, connected: 1, epoch,
      inboundCredit: 1, outboundCredit: 1, writer: 0, writeResult: 0 });
  }

  if (s.connected && !s.durableAccepted && s.inboundCredit > 0) {
    add('durable_enqueue', { ...s, durableAccepted: 1,
      requestEpoch: s.epoch, inboundCredit: s.inboundCredit - 1 });
  }

  if (s.durableAccepted && !s.clientAccepted)
    add('client_accept_receipt', { ...s, clientAccepted: 1 });

  // A retry/duplicate worker invocation may occur, but the effect is keyed
  // by one idempotency key and is applied at most once.
  if (s.durableAccepted && s.effectCount === 0) {
    add('worker_effect_commit', { ...s, effectCount: 1, resultReady: 1,
      resultEpoch: s.requestEpoch });
  }
  if (s.durableAccepted && s.effectCount === 1 && s.resultReady === 0)
    add('duplicate_worker_redelivery', { ...s, resultReady: 1,
      resultEpoch: s.requestEpoch });

  // The session writer is exclusive and only writes a result for its current
  // connection epoch. A stale result is retained/reconciled, never written.
  if (s.connected && s.resultReady && s.resultEpoch === s.epoch &&
      s.outboundCredit > 0 && s.writer === 0 && !s.delivered) {
    add('start_result_write', { ...s, writer: 1, writeResult: 1,
      outboundCredit: s.outboundCredit - 1 });
  }

  if (s.writer === 1 && s.writeResult === 1) {
    add('finish_result_write', { ...s, writer: 0, writeResult: 0,
      outboundCredit: s.outboundCredit + 1, delivered: 1, resultReady: 0 });
  }

  // A competing logical producer cannot start another write on this stream.
  if (s.writer === 1)
    add('second_writer_rejected', { ...s });

  if (s.connected)
    add('disconnect', { ...s, connected: 0, inboundCredit: 0,
      outboundCredit: 0, writer: 0, writeResult: 0, delivered: 0 });

  // The worker result retains the request's old epoch until an authenticated
  // resume/reconciliation protocol explicitly decides its disposition.
  if (s.connected && s.resultReady && s.resultEpoch !== s.epoch &&
      !s.delivered)
    add('stale_result_rejected', { ...s });

  return out;
}

export function run() {
  const states = new Map([[key(initial()), initial()]]);
  const todo = [initial()];
  const coverage = Object.create(null);
  let transitions = 0;

  while (todo.length) {
    const s = todo.shift();
    for (const [op, next] of successors(s)) {
      transitions++;
      coverage[op] = (coverage[op] ?? 0) + 1;
      assert.ok(invariant(next), `invariant failed after ${op}: ${JSON.stringify(next)}`);
      const k = key(next);
      if (!states.has(k)) {
        states.set(k, next);
        todo.push(next);
      }
    }
  }

  for (const op of ['connect_or_reconnect','durable_enqueue','client_accept_receipt',
    'worker_effect_commit','duplicate_worker_redelivery','start_result_write',
    'finish_result_write','second_writer_rejected','disconnect','stale_result_rejected']) {
    assert.ok(coverage[op] > 0, `transition not covered: ${op}`);
  }
  assert.ok(states.size > 10, 'state exploration unexpectedly small');

  // Counterexample 1: accept a request before the durable queue admission.
  const ackBeforeDurable = { ...initial(), clientAccepted: 1, durableAccepted: 0 };
  assert.equal(invariant(ackBeforeDurable), false,
    'client acceptance must follow durable work admission');

  // Counterexample 2: ignore the connection epoch when routing worker results.
  const staleReply = { ...initial(), connected: 1, epoch: 2, inboundCredit: 0,
    outboundCredit: 1, durableAccepted: 1, clientAccepted: 1, requestEpoch: 1,
    effectCount: 1, resultReady: 1, resultEpoch: 1 };
  assert.equal(invariant(staleReply), true,
    'a stale but pending reply is retained state, not a corrupt state');
  const brokenStaleWrite = { ...staleReply, writer: 1, writeResult: 1,
    outboundCredit: 0 };
  assert.equal(invariant(brokenStaleWrite), false,
    'old epoch result must not be written on a replacement connection');

  // Counterexample 3: a second writer races the already active session writer.
  const oneWriter = { ...initial(), connected: 1, epoch: 1, writer: 1,
    writeResult: 1, outboundCredit: 0, durableAccepted: 1, requestEpoch: 1,
    effectCount: 1, resultReady: 1, resultEpoch: 1 };
  const twoWriters = { ...oneWriter, writer: 2 };
  assert.equal(invariant(oneWriter), true);
  assert.equal(invariant(twoWriters), false,
    'one raw TCP session cannot have two simultaneous physical writers');

  // Counterexample 4: accept more work than available inbound credit.
  const noCredit = { ...initial(), connected: 1, epoch: 1,
    inboundCredit: 0, durableAccepted: 1, requestEpoch: 1, admittedWithoutCredit: 1 };
  assert.equal(invariant(noCredit), false,
    'durable enqueue requires an available admission credit');

  // Counterexample 5: a duplicate worker delivery applies the side effect twice.
  const duplicateEffect = { ...initial(), durableAccepted: 1, requestEpoch: 1,
    effectCount: 2, resultReady: 1, resultEpoch: 1 };
  assert.equal(invariant(duplicateEffect), false,
    'idempotency key/effect receipt fences duplicate worker effects');

  const report = {
    status: 'PASS',
    reachableStates: states.size,
    transitions,
    transitionCoverage: coverage,
    counterexamplesRejected: 5,
    bounds: {
      connectionEpochs: 2,
      inboundCredits: 1,
      outboundCredits: 1,
      logicalRequests: 1,
      workerEffectsPerIdempotencyKey: 1,
      simultaneousPhysicalWriters: 1
    },
    assumptions: [
      'durable queue admission is the client-accepted boundary',
      'worker effect commit is protected by a stable idempotency key',
      'connection epoch is minted by a trusted session registry and never reused',
      'the session writer is the only physical writer for its TCP stream',
      'stale worker replies are retained/reconciled or expired, never blindly redirected',
      'provider delivery is at-least-once and may duplicate',
      'finite-state exploration does not establish unbounded liveness or real socket behavior'
    ]
  };
  console.log(JSON.stringify(report));
  console.log('PASS: bounded session/channel/worker safety model only; no provider, TCP or backend refinement proof is claimed.');
  return report;
}

run();
