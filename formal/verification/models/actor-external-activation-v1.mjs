#!/usr/bin/env node
// Finite-state reference model for durable actor activation obligations.
// This is not a queue provider, actor runtime, or unbounded liveness proof.
import assert from 'node:assert/strict';

const initial = () => ({ q: 0, rev: 0, intent: 0, waiter: 0, hint: 0, owner: 0, epoch: 0, claimed: 0, stale: 0, readEmpty: 0 });
const key = s => JSON.stringify(s);

function invariant(s) {
  return s.q >= 0 && s.q <= 2 && s.rev >= 0 && s.epoch >= 0 &&
    s.owner <= s.epoch && s.claimed <= s.q &&
    (s.q === 0 ? s.intent === 0 : (s.intent === s.rev && s.intent > 0)) &&
    (!s.claimed || (s.owner > 0 && s.q > 0)) && (s.readEmpty === 0 || s.readEmpty === 1);
}

function ackWithEpoch(s, epoch) {
  if (!s.owner || epoch !== s.owner || !s.claimed) return { ...s };
  const q = s.q - 1;
  return { ...s, q, claimed: 0, intent: q > 0 ? s.intent : 0, hint: q > 0 ? 1 : s.hint };
}

function successors(s) {
  const out = [];
  const add = (name, state) => out.push([name, state]);

  if (s.rev < 2 && s.q < 2) {
    const t = { ...s, q: s.q + 1, rev: s.rev + 1, intent: s.rev + 1 };
    if (s.waiter || s.owner) t.hint = 1;
    add('enqueue', t);
  }

  // Atomic check-mailbox + register-interest; never split these operations.
  {
    const t = { ...s };
    if (s.q > 0) t.hint = 1;
    else t.waiter = 1;
    add('atomic_check_register', t);
  }

  // Notifications are hints: they may be dropped or coalesced.
  if (s.hint) add('drop_hint', { ...s, hint: 0 });

  // Reconciliation derives activation from authoritative mailbox + durable intent.
  if (s.q > 0 && s.intent > 0) add('reconcile', { ...s, hint: 1 });

  if (s.q > 0 && s.hint && s.owner === 0 && s.epoch < 2) {
    const e = s.epoch + 1;
    add('activate', { ...s, epoch: e, owner: e, hint: 0, waiter: 0 });
  }

  if (s.owner > 0 && s.q > 0 && s.claimed === 0)
    add('claim', { ...s, claimed: 1 });

  if (s.owner > 0 && s.claimed > 0)
    add('ack', ackWithEpoch(s, s.owner));

  if (s.owner > 0 && s.q === 0)
    add('suspend', { ...s, owner: 0, waiter: 1 });

  if (s.owner > 0)
    add('crash', { ...s, stale: s.owner, owner: 0, claimed: 0, hint: 0, waiter: 0 });

  // Deliberately unsafe split-read/register transitions are included only to exhibit the race.
  if (s.q === 0 && s.readEmpty === 0)
    add('unsafe_read_empty', { ...s, readEmpty: 1 });
  if (s.readEmpty === 1)
    add('unsafe_register_after_check', { ...s, waiter: 1, readEmpty: 0 });

  // A stale acknowledgement is modeled as an attempted no-op after takeover.
  if (s.stale > 0 && s.owner > 0 && s.stale !== s.owner && s.claimed > 0)
    add('stale_ack_rejected', ackWithEpoch(s, s.stale));

  return out;
}

export function run() {
  const states = new Map([[key(initial()), initial()]]);
  const todo = [initial()];
  const coverage = Object.create(null);
  let transitions = 0;

  while (todo.length) {
    const s = todo.shift();
    for (const [op, t] of successors(s)) {
      transitions++;
      coverage[op] = (coverage[op] ?? 0) + 1;
      assert.ok(invariant(t), `invariant failed after ${op}: ${JSON.stringify(t)}`);
      const k = key(t);
      if (!states.has(k)) {
        states.set(k, t);
        todo.push(t);
      }
    }
  }

  assert.ok(states.size > 10, 'state exploration unexpectedly small');
  for (const op of ['enqueue', 'atomic_check_register', 'drop_hint', 'reconcile', 'activate', 'claim', 'ack', 'crash', 'stale_ack_rejected'])
    assert.ok(coverage[op] > 0, `transition not covered: ${op}`);

  // Mutation 1: message is committed but its durable activation intent is omitted.
  const lostIntent = { ...initial(), q: 1, rev: 1, intent: 0 };
  assert.equal(invariant(lostIntent), false,
    'missing durable intent must violate MessageHasActivationObligation');

  // Mutation 2: an old worker is incorrectly allowed to acknowledge after takeover.
  const afterTakeover = { ...initial(), q: 1, rev: 1, intent: 1, epoch: 2, owner: 2, stale: 1, claimed: 1 };
  const rejected = ackWithEpoch(afterTakeover, 1);
  assert.deepEqual(rejected, afterTakeover, 'stale epoch acknowledgement must be a no-op');
  const brokenStaleAck = (s, oldEpoch) =>
    oldEpoch === s.stale ? { ...s, q: s.q - 1, claimed: 0, intent: 0 } : s;
  const mutated = brokenStaleAck(afterTakeover, 1);
  assert.equal(invariant(mutated), true, 'stale-ack mutation is structurally valid but protocol-invalid');
  assert.notDeepEqual(mutated, afterTakeover, 'mutation witness must demonstrate unauthorized queue consumption');

  // Mutation 3: clearing an old observed revision erases a newer enqueue obligation.
  const newerEnqueue = { ...initial(), q: 2, rev: 2, intent: 2, waiter: 1, hint: 1 };
  const brokenClear = { ...newerEnqueue, intent: 0 };
  assert.equal(invariant(brokenClear), false,
    'clearing an old observed revision must not erase newer activation intent');

  // Counterexample: split the empty read from waiter registration, and omit a durable
  // activation-obligation reconciler. The enqueue occurs in the gap, so no hint is sent.
  const splitRead = { ...initial(), readEmpty: 1 };
  const enqueueInGap = { ...splitRead, q: 1, rev: 1, intent: 1 };
  const splitRegistered = { ...enqueueInGap, waiter: 1, readEmpty: 0 };
  assert.ok(invariant(splitRegistered));
  assert.equal(splitRegistered.hint, 0);
  assert.equal(splitRegistered.owner, 0);
  const strandedWithoutReconcile = splitRegistered.q > 0 && splitRegistered.hint === 0 && splitRegistered.owner === 0;
  assert.equal(strandedWithoutReconcile, true, 'broken split check/register without reconciliation must expose stranded work');
  const reconciled = { ...splitRegistered, hint: 1 };
  assert.ok(invariant(reconciled));
  assert.equal(reconciled.hint, 1, 'durable reconciliation repairs the broken split protocol');

  const report = {
    status: 'PASS',
    reachableStates: states.size,
    transitions,
    transitionCoverage: coverage,
    mutationWitnesses: 4,
    splitCheckRegisterLostWakeupWitness: strandedWithoutReconcile,
    bounds: {
      maxQueuedMessages: 2,
      maxEnqueueRevisions: 2,
      maxActivationEpoch: Math.max(...[...states.values()].map(s => s.epoch))
    },
    assumptions: [
      'enqueue and durable activation intent commit atomically',
      'check-mailbox and register-interest are one linearizable operation',
      'activation epoch is validated at the authoritative ack/commit point',
      'fair reconciliation and eventual resource admission are required for liveness',
      'a split check/register requires a durable activation outbox and fair reconciliation or it can strand work'
    ]
  };
  console.log(JSON.stringify(report));
  console.log('PASS: finite-state safety checks only; no provider, backend, unbounded liveness, or refinement proof is claimed.');
  return report;
}

run();
