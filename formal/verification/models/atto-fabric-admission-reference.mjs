// Bounded reference model, not a runtime implementation.
// Run: node models/atto-fabric-admission-reference.mjs
import assert from 'node:assert/strict';
function explore(weakened) {
  const initial = { epoch: 0, staged: -1, active: -1, authorized: true };
  const queue = [initial], seen = new Set();
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i], key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    if (s.active !== -1 && s.active !== s.epoch) return { violation: 'stale activation', states: seen.size };
    const next = [];
    if (s.authorized) next.push({...s, staged:s.epoch});
    if (s.staged !== -1 && s.authorized && (weakened || s.staged === s.epoch))
      next.push({...s, active:s.staged});
    if (s.epoch < 2) next.push({...s, epoch:s.epoch+1, active:-1});
    next.push({...s, authorized:false, active:-1});
    next.push({...s, authorized:true});
    for (const n of next) if (!seen.has(JSON.stringify(n))) queue.push(n);
  }
  return { violation:null, states:seen.size };
}
const safe = explore(false), mutant = explore(true);
assert.equal(safe.violation, null);
assert.equal(mutant.violation, 'stale activation');
console.log(JSON.stringify({safe, mutant}));
