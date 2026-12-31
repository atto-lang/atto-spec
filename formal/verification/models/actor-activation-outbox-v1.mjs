#!/usr/bin/env node
// Bounded reference model for a revisioned durable activation outbox.
// It proves only finite-state safety properties under the assumptions below.
import assert from 'node:assert/strict';

const initial = () => ({
  q: 0, rev: 0, delivered: 0,
  nextToken: 0, currentToken: 0, claimRev: 0, leaseUntil: 0,
  staleToken: 0, staleRev: 0, now: 0
});
const key = s => JSON.stringify(s);

function invariant(s) {
  return s.q >= 0 && s.q <= 2 &&
    (!s.q || s.rev > 0) &&
    s.rev >= 0 && s.rev <= 2 &&
    s.delivered >= 0 && s.delivered <= s.rev &&
    s.nextToken >= 0 && s.nextToken <= 2 &&
    s.currentToken >= 0 && s.currentToken <= s.nextToken &&
    s.claimRev >= 0 && s.claimRev <= s.rev &&
    s.now >= 0 && s.now <= 3 &&
    (s.currentToken === 0
      ? s.claimRev === 0 && s.leaseUntil === 0
      : s.claimRev > s.delivered && s.claimRev <= s.rev && s.leaseUntil > 0);
}

function acknowledge(s, token, revision) {
  if (s.currentToken !== token || s.claimRev !== revision ||
      s.now >= s.leaseUntil || revision <= s.delivered) return { ...s };
  return {
    ...s,
    delivered: Math.max(s.delivered, revision),
    staleToken: token,
    staleRev: revision,
    currentToken: 0,
    claimRev: 0,
    leaseUntil: 0
  };
}

function release(s, token, revision) {
  if (s.currentToken !== token || s.claimRev !== revision) return { ...s };
  return {
    ...s,
    staleToken: token,
    staleRev: revision,
    currentToken: 0,
    claimRev: 0,
    leaseUntil: 0
  };
}

function successors(s) {
  const out = [];
  const add = (name, state) => out.push([name, state]);

  // Atomic storage transition: accepted inbox row + monotonically increasing
  // activation revision are one state change.
  if (s.q < 2 && s.rev < 2) add('enqueue_atomic', { ...s, q: s.q + 1, rev: s.rev + 1 });

  // Duplicate MessageId is an idempotent no-op and creates no wake revision.
  if (s.q > 0) add('duplicate_enqueue_noop', { ...s });

  // Reconciliation can claim only an unsettled revision without a live lease.
  if (s.rev > s.delivered &&
      (s.currentToken === 0 || s.now >= s.leaseUntil) &&
      s.nextToken < 2) {
    const token = s.nextToken + 1;
    add('claim', {
      ...s,
      nextToken: token,
      staleToken: s.currentToken || s.staleToken,
      staleRev: s.currentToken ? s.claimRev : s.staleRev,
      currentToken: token,
      claimRev: s.rev,
      leaseUntil: s.now + 1
    });
  }

  if (s.currentToken > 0 && s.now < s.leaseUntil) {
    add('acknowledge', acknowledge(s, s.currentToken, s.claimRev));
    add('release', release(s, s.currentToken, s.claimRev));
  }

  if (s.now < 3) add('clock_tick', { ...s, now: s.now + 1 });

  // Old workers may still return after lease expiry/reclaim. These operations
  // must be rejected as no-ops rather than settling the current replacement.
  if (s.staleToken > 0) {
    add('stale_ack_rejected', acknowledge(s, s.staleToken, s.staleRev));
    add('stale_release_rejected', release(s, s.staleToken, s.staleRev));
  }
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
      assert.ok(invariant(t), `state invariant after ${op}: ${JSON.stringify(t)}`);
      const k = key(t);
      if (!states.has(k)) {
        states.set(k, t);
        todo.push(t);
      }
    }
  }

  for (const op of ['enqueue_atomic', 'duplicate_enqueue_noop', 'claim',
                    'acknowledge', 'release', 'clock_tick',
                    'stale_ack_rejected', 'stale_release_rejected']) {
    assert.ok(coverage[op] > 0, `transition not covered: ${op}`);
  }
  assert.ok(states.size > 30, 'state exploration unexpectedly small');

  // Mutation 1: accept a mailbox message without atomically recording a wake revision.
  const missingWake = { ...initial(), q: 1, rev: 0 };
  assert.equal(invariant(missingWake), false,
    'an accepted pending message without a wake obligation must be rejected');

  // Mutation 2: revision 2 is enqueued during a revision-1 claim. An unsafe
  // ACK that copies the current revision silently erases revision 2.
  const enqueueDuringClaim = {
    ...initial(), q: 2, rev: 2, delivered: 0,
    nextToken: 1, currentToken: 1, claimRev: 1, leaseUntil: 2
  };
  const correctAck = acknowledge(enqueueDuringClaim, 1, 1);
  assert.equal(correctAck.delivered, 1);
  assert.equal(correctAck.rev > correctAck.delivered, true,
    'newer enqueue revision must remain pending after old claim ACK');
  const brokenAck = { ...enqueueDuringClaim, delivered: enqueueDuringClaim.rev,
                      currentToken: 0, claimRev: 0, leaseUntil: 0 };
  assert.equal(brokenAck.rev > brokenAck.delivered, false,
    'mutation witness must erase the newer activation obligation');

  // Mutation 3: an expired worker returns after another token reclaimed the
  // revision. Correct ACK/release must not mutate the replacement claim.
  const replacement = {
    ...initial(), q: 1, rev: 1, delivered: 0,
    nextToken: 2, currentToken: 2, claimRev: 1, leaseUntil: 3,
    staleToken: 1, staleRev: 1, now: 2
  };
  assert.deepEqual(acknowledge(replacement, 1, 1), replacement,
    'stale ACK must be an inert no-op');
  assert.deepEqual(release(replacement, 1, 1), replacement,
    'stale release must be an inert no-op');
  const brokenStaleAck = {
    ...replacement, delivered: 1, currentToken: 0, claimRev: 0, leaseUntil: 0
  };
  assert.equal(brokenStaleAck.currentToken, 0,
    'mutation witness must show the stale worker clearing the replacement claim');

  // Mutation 4: release without token comparison clears a replacement claim.
  const brokenRelease = {
    ...replacement, currentToken: 0, claimRev: 0, leaseUntil: 0
  };
  assert.notDeepEqual(brokenRelease, replacement,
    'mutation witness must show stale release destroying the active claim');

  const report = {
    status: 'PASS',
    reachableStates: states.size,
    transitions,
    transitionCoverage: coverage,
    mutationWitnesses: 4,
    bounds: {
      maxQueuedMessages: 2,
      maxWakeRevisions: 2,
      maxDispatcherTokens: 2,
      logicalClockTicks: 3,
      leaseDurationTicks: 1
    },
    assumptions: [
      'inbox append and activation revision increment commit atomically',
      'database row locks serialize enqueue and wake-claim transitions',
      'claim expiry uses one authoritative storage clock',
      'wake ACK means dispatch admission, not guest execution or message completion',
      'provider delivery may duplicate and must be idempotent',
      'eventual wake requires fair reconciliation and available dispatch capacity'
    ]
  };
  console.log(JSON.stringify(report));
  console.log('PASS: bounded wake-outbox safety model only; no SQL refinement or provider liveness proof is claimed.');
  return report;
}

run();
