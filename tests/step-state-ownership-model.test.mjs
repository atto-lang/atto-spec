// A small model of S-70 in proposals/await-commit-boundary-v1.md, checked over
// every schedule. It is hand written and says nothing about any compiler.
//
// One actor, one state, one Mutex, a few receives. Each receive is a list of
//   get, put      read the count into a local; write the local plus one
//   await         ends the step and commits
//   lock, unlock  the Mutex; no await in between
//   fail          fails the actor
// Actors do not wait on each other inside a step, so one actor is enough.
import test from 'node:test';
import assert from 'node:assert/strict';

const RULE = { hold: true, lockAwaits: true, upgrade: false };

function explore(programs, rule = RULE) {
  const found = { deadlock: false, dirty: false, finals: new Set() };
  const seen = new Set();
  const start = {
    live: 0, committed: 0, writer: -1, mutex: -1, queue: [], readers: [],
    r: programs.map(() => ({ pc: 0, local: 0, wrote: false })),
  };
  const writes = programs.map(p => p.includes('put'));
  const exclusive = i => writes[i];
  const release = (s, i) => {
    if (s.r[i].wrote) s.committed = s.live;
    s.r[i].wrote = false;
    if (s.writer === i) s.writer = -1;
    s.readers = s.readers.filter(x => x !== i);
  };
  const holds = (s, i, full) => s.writer === i || (!full && s.readers.includes(i));

  // Returns the next state, or null when receive i has to wait.
  const step = (old, i) => {
    const s = structuredClone(old), me = s.r[i], op = programs[i][me.pc];
    if (op === 'get' || op === 'put') {
      if (rule.hold) {
        const full = rule.upgrade ? op === 'put' : exclusive(i);
        if (!holds(s, i, full)) {
          const others = s.readers.filter(x => x !== i);
          const free = s.writer === -1 && (!full || others.length === 0);
          const first = s.queue.length === 0 || s.queue[0] === i || rule.upgrade;
          if (!free || !first) {
            if (s.queue.includes(i)) return null;
            s.queue.push(i); // joins the line; a visible change
            return s;
          }
          s.queue = s.queue.filter(x => x !== i);
          if (full) s.writer = i; else s.readers.push(i);
        }
      }
      if (op === 'get') {
        if (s.r.some((x, j) => j !== i && x.wrote)) found.dirty = true;
        me.local = s.live;
      } else { s.live = me.local + 1; me.wrote = true; }
    } else if (op === 'lock') {
      if (rule.lockAwaits) {
        // Waiting for a Mutex is an await: commit and let go of the state first.
        if (s.writer === i || s.readers.includes(i)) { release(s, i); return s; }
      }
      if (s.mutex !== -1) return null;
      s.mutex = i;
    } else if (op === 'unlock') s.mutex = -1;
    else if (op === 'await') release(s, i);
    else if (op === 'fail') {
      s.live = s.committed;
      found.finals.add(s.live);
      return 'failed'; // every live receive of this incarnation ends
    }
    if (++me.pc === programs[i].length) release(s, i);
    return s;
  };

  const work = [start];
  while (work.length) {
    const s = work.pop(), key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    const alive = s.r.map((x, i) => i).filter(i => s.r[i].pc < programs[i].length);
    if (alive.length === 0) { found.finals.add(s.committed); continue; }
    const next = alive.map(i => step(s, i)).filter(Boolean);
    if (next.length === 0) found.deadlock = true;
    for (const n of next) if (n !== 'failed') work.push(n);
  }
  return found;
}

// Every receive up to `max` operations that keeps awaits outside the Mutex.
function receives(max) {
  const all = [];
  const grow = (p, locked) => {
    if (p.length && !locked) all.push(p);
    if (p.length === max) return;
    for (const op of ['get', 'put', ...(locked ? ['unlock'] : ['lock', 'await'])])
      grow([...p, op], op === 'lock' ? true : op === 'unlock' ? false : locked);
  };
  grow([], false);
  return all;
}

test('no deadlock and no uncommitted read, for every pair up to 4 operations and triple up to 2', () => {
  const four = receives(4), short = receives(2);
  let runs = 0;
  const check = programs => {
    const f = explore(programs);
    assert.ok(!f.deadlock && !f.dirty, JSON.stringify(programs));
    runs++;
  };
  for (let i = 0; i < four.length; i++) for (let j = i; j < four.length; j++) check([four[i], four[j]]);
  for (let i = 0; i < short.length; i++) for (let j = i; j < short.length; j++)
    for (let k = j; k < short.length; k++) check([short[i], short[j], short[k]]);
  assert.ok(runs > 1_000, `${runs}`);
});

test('updates in one step are never lost', () => {
  assert.deepEqual([...explore([['get', 'put'], ['get', 'put'], ['get', 'put']]).finals], [3]);
});

test('a failed step is undone and nobody saw it', () => {
  const f = explore([['get', 'put', 'fail'], ['get']]);
  assert.ok(!f.dirty);
  assert.deepEqual([...f.finals], [0]);
});

test('control: releasing the state after each block loses updates and leaks uncommitted state', () => {
  const f = explore([['get', 'put', 'get'], ['get', 'put', 'get']], { ...RULE, hold: false });
  assert.ok(f.dirty && f.finals.has(1));
});

test('control: starting as a reader and upgrading deadlocks', () => {
  assert.ok(explore([['get', 'put'], ['get', 'put']], { ...RULE, upgrade: true }).deadlock);
});

test('control: waiting for a Mutex while keeping the state deadlocks', () => {
  const programs = [['get', 'put', 'lock', 'unlock'], ['lock', 'get', 'unlock']];
  assert.ok(explore(programs, { ...RULE, lockAwaits: false }).deadlock);
  assert.ok(!explore(programs).deadlock);
});
