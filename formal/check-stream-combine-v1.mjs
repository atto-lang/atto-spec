// Bounded, source-free reference for Stream.merge and Stream.zip in
// language/iterator-stream-lazy-v1.md. Explores every interleaving of item
// arrival, source end and consumer demand. Each mutant breaks one MUST rule and
// must be caught. This is NOT compiled AttoLang conformance.
const assert = (ok, msg) => { if (!ok) throw Error(msg); };
const range = n => [...Array(n).keys()];

// merge. Source i will produce lengths[i] items. An item is [source, index].
function merge(lengths, mut = "") {
  const k = lengths.length, bad = new Set(), seen = new Set();
  const total = lengths.reduce((a, b) => a + b, 0);
  const work = [{ arrived: range(k).map(() => 0), closed: range(k).map(() => false),
    held: range(k).map(() => 0), next: range(k).map(() => 0), out: 0, start: 0,
    demand: false, done: false, waits: range(k).map(() => 0) }];
  while (work.length) {
    const s = work.pop(), key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    if (s.done && s.out !== total) bad.add("ended without delivering each item exactly once");
    if (s.held.some(h => h > 1)) bad.add("held more than one item per source");
    if (s.waits.some(w => w >= k)) bad.add("ready source starved");
    const step = f => { const t = structuredClone(s); f(t); work.push(t); };
    range(k).forEach(i => {
      if (s.arrived[i] < lengths[i]) step(t => { t.arrived[i]++; });
      else if (!s.closed[i]) step(t => { t.closed[i] = true; });
      // An open pull may commit an arrived item while the consumer waits or not.
      const room = s.held[i] === 0 || mut === "prefetch";
      if (s.next[i] + s.held[i] < s.arrived[i] && room) step(t => { t.held[i]++; });
    });
    if (s.done) continue;
    if (!s.demand) { step(t => { t.demand = true; }); continue; }
    const ready = i => s.next[i] < s.arrived[i];
    const ended = i => s.closed[i] && s.next[i] === lengths[i];
    const order = range(k).map(o => (s.start + o) % k);
    const pick = order.find(ready);
    if (pick !== undefined) step(t => {
      t.next[pick]++;
      if (t.held[pick]) t.held[pick]--;
      t.out += mut === "drop" ? 0 : mut === "duplicate" ? 2 : 1;
      if (mut !== "no-rotation") t.start = (pick + 1) % k;
      t.waits = range(k).map(i => i !== pick && ready(i) ? s.waits[i] + 1 : 0);
      t.demand = false;
    });
    else if (mut === "end-early" ? range(k).some(ended) : range(k).every(ended)) step(t => { t.done = true; });
  }
  if (![...seen].some(x => JSON.parse(x).done)) bad.add("never ended");
  return { states: seen.size, bad };
}

// zip. Deterministic given lengths: count rows and items taken from each source.
function zip(lengths, mut = "") {
  const bad = new Set(), taken = lengths.map(() => 0);
  let rows = 0, ended = false;
  while (!ended && rows <= 9) {
    let row = 0;
    for (let i = 0; i < lengths.length; i++) {
      if (taken[i] === lengths[i]) {
        ended = true;
        if (mut !== "keep-pulling") break;
      } else { taken[i]++; row++; }
    }
    if (row === lengths.length || (mut === "partial-row" && row > 0)) rows++;
  }
  const shortest = Math.min(...lengths), at = lengths.indexOf(shortest);
  if (rows !== shortest) bad.add("row count is not the shortest length");
  lengths.forEach((n, i) => {
    if (taken[i] !== shortest + (i < at ? 1 : 0)) bad.add("took more than the partial row needs");
  });
  return bad;
}

function sweep(mut = "") {
  const bad = new Set();
  let states = 0, cases = 0;
  for (const lengths of [[0], [2], [0, 0], [0, 2], [1, 2], [3, 1], [2, 2], [1, 1, 1], [2, 0, 1]]) {
    const r = merge(lengths, mut);
    states += r.states; r.bad.forEach(b => bad.add(b));
  }
  for (const a of range(4)) for (const b of range(4)) for (const c of [null, ...range(4)]) {
    cases++;
    zip(c === null ? [a, b] : [a, b, c], mut).forEach(x => bad.add(x));
  }
  return { states, cases, bad: [...bad] };
}

const base = sweep();
assert(base.bad.length === 0, base.bad.join("; "));
const killed = {};
for (const m of ["prefetch", "drop", "duplicate", "no-rotation", "end-early", "keep-pulling", "partial-row"]) {
  const r = sweep(m);
  assert(r.bad.length > 0, `mutant survived: ${m}`);
  killed[m] = r.bad[0];
}
const summary = { mergeStates: base.states, zipCases: base.cases, killed };
console.log(JSON.stringify(summary));
export default summary;
