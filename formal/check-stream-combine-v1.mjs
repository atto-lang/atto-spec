// Bounded, source-free reference for stream.merge and stream.zip in
// language/iterator-stream-lazy-v1.md. Explores every interleaving of item
// arrival, source end or failure, pull completion, consumer demand and one
// cancellation. Each mutant breaks one MUST rule and must be caught.
// This is NOT compiled AttoLang conformance.
const assert = (ok, msg) => { if (!ok) throw Error(msg); };
const range = n => [...Array(n).keys()];

// merge. Source i produces items 0..lengths[i]-1 and then ends, or fails when
// i === failing. `held` lists items an open pull took that are not delivered.
function merge(lengths, failing, mut = "") {
  const k = lengths.length, bad = new Set(), seen = new Set();
  const each = v => range(k).map(() => v);
  const work = [{arrived: each(0), over: each(false), open: each(false), ended: each(""), held: range(k).map(() => []),
    taken: each(0), delivered: each(0), waits: each(0), start: 0, demand: false, asked: false, cancelled: false, result: ""}];
  if (mut === "eager-start") work[0].open = each(true);
  let finished = false;
  while (work.length) {
    const s = work.pop(), key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!s.asked && s.open.some(Boolean)) bad.add("pulled a source before the first demand");
    if (s.held.some(h => h.length > 1)) bad.add("held more than one item per source");
    if (s.waits.some(w => w >= k)) bad.add("ready source starved");
    if (s.result === "done") {
      if (failing !== null) bad.add("a source failure was hidden");
      if (lengths.some((n, i) => s.delivered[i] !== n)) bad.add("ended without delivering each item exactly once");
    }
    if (s.result) { finished = true; if (mut !== "failure-not-sticky" || s.result === "done") continue; }

    let successors = 0;
    const step = f => { const t = structuredClone(s); f(t); successors++; work.push(t); };
    const deliver = (t, i) => {
      const item = mut === "duplicate" ? t.held[i][0] : t.held[i].shift();
      if (mut !== "drop") {
        if (item !== t.delivered[i]) bad.add("an item was reordered, repeated or lost");
        t.delivered[i] = item + 1;
      }
      if (t.result) bad.add("delivered an item after the failure was reported");
      if (mut !== "no-rotation") t.start = (i + 1) % k;
      t.waits = range(k).map(j => j !== i && s.held[j].length ? s.waits[j] + 1 : 0);
      t.demand = false;
    };
    if (s.result) { // failure-not-sticky: keep serving after the failure
      range(k).filter(i => s.held[i].length).forEach(i => step(t => deliver(t, i)));
      continue;
    }

    range(k).forEach(i => {
      if (s.arrived[i] < lengths[i]) step(t => { t.arrived[i]++; });
      else if (!s.over[i]) step(t => { t.over[i] = true; });
      if (!s.open[i]) return;
      // An open pull completes with an item, the end or the failure, whether
      // or not the consumer is waiting.
      if (s.taken[i] < s.arrived[i]) step(t => {
        t.held[i].push(mut === "reorder" ? s.arrived[i] - 1 : s.taken[i]);
        t.taken[i]++;
        t.open[i] = mut === "prefetch" && t.held[i].length < 2;
      });
      else if (s.over[i]) step(t => {
        t.open[i] = false;
        t.ended[i] = i === failing && mut !== "hide-failure" ? "failed" : "done";
      });
    });

    if (!s.demand) step(t => { t.demand = t.asked = true; });
    else {
      if (!s.cancelled) step(t => {
        t.cancelled = true;
        t.demand = false;
        if (mut !== "leave-reader") t.open = each(false);
        else if (t.open.some(Boolean)) bad.add("cancellation left a reader behind");
        if (mut === "cancel-drops-held") t.held = range(k).map(() => []);
      });
      const order = range(k).map(o => (s.start + o) % k);
      const ready = order.find(i => s.held[i].length || s.ended[i] === "failed");
      // The scan opens a pull on each idle source it passes before a ready one.
      const passed = ready === undefined ? [] : order.slice(0, order.indexOf(ready)).filter(i => !s.open[i] && !s.ended[i]);
      if (passed.length) step(t => { passed.forEach(i => { t.open[i] = true; }); });
      if (ready !== undefined && s.held[ready].length) {
        if (!(mut === "stall-when-closed" && s.over.every(Boolean))) step(t => deliver(t, ready));
      } else if (ready !== undefined) step(t => { t.result = "failed"; });
      else {
        const idle = order.filter(i => !s.open[i] && !s.ended[i]);
        if (idle.length) step(t => { idle.forEach(i => { t.open[i] = true; }); });
        const ended = i => s.ended[i] === "done";
        if (mut === "end-early" ? order.some(ended) : order.every(ended)) step(t => { t.result = "done"; });
      }
    }
    if (successors === 0) bad.add("the consumer waits forever");
  }
  if (!finished) bad.add("never ended");
  return {states: seen.size, bad};
}

// zip. A row pulls its sources left to right. The pull numbered `cancelAt` is
// cancelled once before it completes, and the consumer then asks again.
function zip(lengths, cancelAt, mut = "") {
  const bad = new Set(), taken = lengths.map(() => 0);
  let rows = 0, ended = false, row = [], pulls = 0;
  while (!ended && rows <= 9) {
    for (let i = row.length; i < lengths.length;) {
      if (pulls++ === cancelAt) {
        if (mut === "cancel-drops-row") { row = []; i = 0; }
        continue;
      }
      if (taken[i] === lengths[i]) {
        ended = true;
        if (mut !== "keep-pulling") break;
      } else row.push(taken[i]++);
      i++;
    }
    if (row.length === lengths.length || (mut === "partial-row" && row.length > 0)) {
      if (row.some(item => item !== row[0])) bad.add("a row mixes items of different positions");
      rows++;
    }
    row = [];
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
  for (const lengths of [[0], [1], [2], [0, 0], [0, 2], [1, 2], [3, 1], [2, 2], [1, 1, 1], [2, 0, 1]]) {
    for (const failing of [null, ...lengths.keys()]) {
      const r = merge(lengths, failing, mut);
      states += r.states; r.bad.forEach(b => bad.add(b));
    }
  }
  for (const a of range(4)) for (const b of range(4)) for (const c of [null, ...range(4)]) {
    const lengths = c === null ? [a, b] : [a, b, c];
    for (const cancelAt of [null, ...range(12)]) {
      cases++;
      zip(lengths, cancelAt, mut).forEach(x => bad.add(x));
    }
  }
  return {states, cases, bad: [...bad]};
}

const base = sweep();
assert(base.bad.length === 0, base.bad.join("; "));
// Each mutant must be caught by the rule it breaks, not by a side effect.
const expected = {
  "prefetch": "held more than one item per source",
  "drop": "ended without delivering each item exactly once",
  "duplicate": "an item was reordered, repeated or lost",
  "reorder": "an item was reordered, repeated or lost",
  "no-rotation": "ready source starved",
  "end-early": "ended without delivering each item exactly once",
  "eager-start": "pulled a source before the first demand",
  "stall-when-closed": "the consumer waits forever",
  "failure-not-sticky": "delivered an item after the failure was reported",
  "hide-failure": "a source failure was hidden",
  "cancel-drops-held": "an item was reordered, repeated or lost",
  "leave-reader": "cancellation left a reader behind",
  "keep-pulling": "took more than the partial row needs",
  "partial-row": "row count is not the shortest length",
  "cancel-drops-row": "a row mixes items of different positions",
};
const killed = {};
for (const [mutant, rule] of Object.entries(expected)) {
  const r = sweep(mutant);
  assert(r.bad.includes(rule), `mutant ${mutant} was not caught by "${rule}": ${r.bad.join("; ") || "survived"}`);
  killed[mutant] = rule;
}
const summary = {mergeStates: base.states, zipCases: base.cases, killed};
console.log(JSON.stringify(summary));
export default summary;
