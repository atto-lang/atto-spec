// AI-assisted by OpenAI ChatGPT. Finite abstract model; not guest execution.
import assert from 'node:assert/strict';

const MAX_TICKETS = 3;
const MAX_EPOCH = 2;
const initial = limit => ({ actor: 'A', limit, epoch: 0, slots: [] });
const live = s => s.slots.filter(p => p !== 'retired').length;
const ticket = (s, seq) => ({ actor: s.actor, epoch: s.epoch, seq });
function setPhase(s, seq, phase) {
  return { ...s, slots: s.slots.map((p, i) => i === seq ? phase : p) };
}
function admit(s) {
  if (live(s) >= s.limit || s.slots.length >= MAX_TICKETS) return s;
  return { ...s, slots: [...s.slots, 'running'] };
}
function event(s, t, kind) {
  if (t.actor !== s.actor || t.epoch !== s.epoch) return s;
  const phase = s.slots[t.seq];
  if (kind === 'suspend' && phase === 'running') return setPhase(s, t.seq, 'suspended');
  if (kind === 'wake' && phase === 'suspended') return setPhase(s, t.seq, 'running');
  if (kind === 'cancel' && ['running', 'suspended'].includes(phase))
    return setPhase(s, t.seq, 'cancelling');
  if (kind === 'complete' && phase === 'running') return setPhase(s, t.seq, 'retired');
  if (kind === 'cleanup' && phase === 'cancelling') return setPhase(s, t.seq, 'retired');
  return s;
}
function recover(s) {
  if (live(s) || s.epoch === MAX_EPOCH) return s;
  return { ...s, epoch: s.epoch + 1, slots: [] };
}
const kinds = ['suspend', 'wake', 'cancel', 'complete', 'cleanup'];
const allowed = {
  running: { suspend: 'suspended', cancel: 'cancelling', complete: 'retired' },
  suspended: { wake: 'running', cancel: 'cancelling' },
  cancelling: { cleanup: 'retired' },
  retired: {},
};
function invariant(s) {
  assert(live(s) <= s.limit, 'admission capacity');
  assert(s.slots.length <= MAX_TICKETS);
  assert(s.slots.every(p => Object.hasOwn(allowed, p)));
}
function checkEvent(s, t, kind, next) {
  const p = s.slots[t.seq];
  const expected = t.actor === s.actor && t.epoch === s.epoch
    ? allowed[p]?.[kind] : undefined;
  if (!expected) assert.equal(next, s, 'invalid or duplicate event must be a no-op');
  else {
    const phases = [...s.slots];
    phases[t.seq] = expected;
    assert.deepEqual(next, { ...s, slots: phases }, 'only the exact ticket may transition');
    assert.equal(live(next), live(s) - Number(expected === 'retired'));
  }
  invariant(next);
}
for (const limit of [1, 2, 3]) {
  const queue = [initial(limit)], seen = new Set();
  let transitions = 0;
  while (queue.length) {
    const s = queue.pop(), key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    invariant(s);
    const admitted = admit(s);
    if (live(s) < limit && s.slots.length < MAX_TICKETS)
      assert.deepEqual(admitted, { ...s, slots: [...s.slots, 'running'] });
    else assert.equal(admitted, s);
    const restored = recover(s);
    if (live(s) || s.epoch === MAX_EPOCH) assert.equal(restored, s);
    else assert.deepEqual(restored, { ...s, epoch: s.epoch + 1, slots: [] });
    queue.push(admitted, restored);
    transitions += 2;
    // All issued/unissued slots, past/current/future epochs and wrong actor.
    for (const actor of ['A', 'B']) {
      for (let epoch = -1; epoch <= MAX_EPOCH + 1; epoch++) {
        for (let seq = -1; seq <= MAX_TICKETS; seq++) {
          for (const kind of kinds) {
            const t = { actor, epoch, seq }, next = event(s, t, kind);
            checkEvent(s, t, kind, next);
            queue.push(next);
            transitions++;
          }
        }
      }
    }
  }
  assert.equal(live(admit(admit(initial(limit)))), Math.min(2, limit));
  console.log('capacity=%d states=%d transitions=%d', limit, seen.size, transitions);
}
// Regression: suspended and cancelling DATA reservations retain serial capacity.
const first = admit(initial(1)), t0 = ticket(first, 0);
const suspended = event(first, t0, 'suspend');
assert.equal(admit(suspended), suspended);
assert.equal(recover(suspended), suspended);
const cancelling = event(suspended, t0, 'cancel');
assert.equal(admit(cancelling), cancelling);
assert.equal(event(cancelling, t0, 'wake'), cancelling);
assert.equal(event(cancelling, t0, 'complete'), cancelling);
const retired = event(cancelling, t0, 'cleanup');
assert.equal(event(retired, t0, 'cleanup'), retired);
// Same-epoch ABA: a new invocation must not reuse the retired ticket.
const second = admit(retired), t1 = ticket(second, 1);
assert.equal(event(second, t0, 'complete'), second);
assert.equal(event(second, t0, 'cleanup'), second);
const restored = admit(recover(event(second, t1, 'complete')));
assert.equal(event(restored, t0, 'complete'), restored);

// Negative controls: demonstrate the checks reject intentionally unsafe transitions.
assert.throws(() => invariant({ ...first, slots: ['running', 'running'] }));
assert.throws(() => checkEvent(suspended, t0, 'cancel', setPhase(suspended, 0, 'retired')));
assert.throws(() => checkEvent(second, t0, 'complete', setPhase(second, 1, 'retired')));
assert.throws(() => checkEvent(restored, t0, 'complete', setPhase(restored, 0, 'retired')));
assert.throws(() => checkEvent(first, { ...t0, actor: 'B' }, 'complete', setPhase(first, 0, 'retired')));
console.log('serial retention, idempotent cleanup, ABA, epoch/actor fencing: PASS (5 negative controls)');
