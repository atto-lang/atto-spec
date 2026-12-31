// Bounded executable reference model; not an AttoLang frontend or proof of liveness.
// Two actors and one identity per exploration. Abstract atomic transitions, no crashes,
// generation/ticket reuse, partial aggregates, allocation, loops or concrete scheduler.
import assert from 'node:assert/strict';
const A = 1, B = 2;
const actorIds = [A, B];
const initial = () => ({ owner: A, settled: 0, loan: false, pending: false, cancelled: false, reason: null });
const key = s => JSON.stringify(s);
const finish = (s, reason) => ({ ...s, owner: 0, settled: s.settled + 1, loan: false,
  pending: false, cancelled: false, reason });

function step(kind, s, action, actor, mutant = '') {
  const own = s.owner === actor && s.settled === 0;
  const idle = own && !s.loan && !s.pending;
  switch (action) {
    case 'move':
      if (!idle) return null;
      return { ...s, owner: mutant === 'duplicate-move' ? A | B : actor === A ? B : A };
    case 'failed-send':
      if (!idle) return null;
      return mutant === 'lost-send' ? { ...s, owner: 0 } : s;
    case 'borrow':
      return idle ? { ...s, loan: true } : null;
    case 'end-borrow':
      return own && s.loan ? { ...s, loan: false } : null;
    case 'settle':
      if (mutant === 'foreign-settle' && !own && s.owner !== 0 && !s.loan && !s.pending)
        return finish(s, 'explicit');
      if (mutant === 'double-settle' && s.settled > 0) return finish(s, 'explicit');
      return idle ? finish(s, 'explicit') : null;
    case 'drop':
      return idle && (kind === 'affine' || mutant === 'linear-drop') ? finish(s, 'drop') : null;
    case 'start-io':
      return idle ? { ...s, pending: true } : null;
    case 'request-cancel':
      if (!own || !s.pending || s.cancelled) return null;
      return mutant === 'early-retire' ? finish(s, 'cancel') : { ...s, cancelled: true };
    case 'complete-io':
      if (!own || !s.pending) return null;
      if (s.cancelled) return mutant === 'lost-cancel' ? { ...s, owner: 0, pending: false, cancelled: false } : finish(s, 'cancel');
      return { ...s, pending: false };
    default: throw new Error(action);
  }
}
const actions = ['move', 'failed-send', 'borrow', 'end-borrow', 'settle', 'drop',
  'start-io', 'request-cancel', 'complete-io'];

// Independent invariants over transitions plus state conservation.
function violations(kind, old, now, action, actor) {
  const errors = [];
  const holders = Number(Boolean(now.owner & A)) + Number(Boolean(now.owner & B));
  if (holders + now.settled !== 1 || now.settled > 1) errors.push('conservation');
  if (kind === 'linear' && now.reason === 'drop') errors.push('linear weakening');
  if (now.settled && (now.owner || now.loan || now.pending || now.cancelled)) errors.push('terminal retirement');
  if (now.cancelled && !now.pending) errors.push('cancellation pending');
  if (old.pending && action !== 'complete-io' && (!now.pending || now.settled)) errors.push('premature retirement');
  if (old.owner !== actor && key(now) !== key(old)) errors.push('foreign authority');
  if (old.loan && (action === 'move' || action === 'settle' || action === 'drop')) errors.push('live loan');
  if (action === 'failed-send' && key(now) !== key(old)) errors.push('failed send conservation');
  if (old.settled && key(now) !== key(old)) errors.push('terminal absorption');
  return errors;
}
function explore(kind, mutant = '') {
  const start = initial(), visited = new Set([key(start)]);
  const queue = [{ s: start, trace: [] }];
  const observed = new Set();
  let admitted = 0, rejected = 0;
  for (let i = 0; i < queue.length; i++) {
    const {s, trace} = queue[i];
    for (const actor of actorIds) for (const action of actions) {
      const n = step(kind, s, action, actor, mutant);
      if (!n) { rejected++; continue; }
      admitted++;
      const nextTrace = [...trace, {actor, action}];
      const errors = violations(kind, s, n, action, actor);
      if (errors.length) return {errors, trace: nextTrace};
      observed.add(action);
      if (n.reason) observed.add('reason:' + n.reason);
      if (!visited.has(key(n))) { visited.add(key(n)); queue.push({s:n, trace:nextTrace}); }
    }
  }
  return {states:visited.size, admitted, rejected, observed:[...observed].sort()};
}
for (const kind of ['affine','linear']) {
  const result = explore(kind);
  assert.equal(result.errors, undefined);
  for (const action of ['move','failed-send','borrow','end-borrow','settle','start-io','request-cancel','complete-io'])
    assert.ok(result.observed.includes(action), 'non-vacuity: ' + action);
  assert.ok(result.observed.includes('reason:cancel'));
  assert.ok(result.observed.includes('reason:explicit'));
  assert.equal(result.observed.includes('reason:drop'), kind === 'affine');
  assert.equal(step(kind, initial(), 'settle', B), null);
  assert.equal(step(kind, step(kind, initial(), 'borrow', A), 'move', A), null);
  assert.equal(step(kind, step(kind, initial(), 'start-io', A), 'drop', A), null);
  assert.equal(step(kind, initial(), 'drop', A) === null, kind === 'linear');
  console.log(kind, JSON.stringify(result));
}
const mutants = [
  ['affine','duplicate-move','conservation'], ['linear','lost-send','conservation'],
  ['linear','linear-drop','linear weakening'], ['linear','double-settle','conservation'],
  ['linear','foreign-settle','foreign authority'], ['affine','early-retire','premature retirement'],
  ['linear','lost-cancel','conservation'],
];
for (const [kind, mutant, expected] of mutants) {
  const result = explore(kind, mutant);
  assert.ok(result.errors?.includes(expected), mutant + ' did not yield expected counterexample');
  console.log('KILLED', mutant, JSON.stringify(result));
}
console.log('MODEL_ONLY_NOT_GUEST_EXECUTION', mutants.length + '/' + mutants.length + ' mutants killed');
