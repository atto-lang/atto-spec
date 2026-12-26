// Bounded, source-free reference for the channel stage in
// language/std-async-composition-v1.md: Future.map_limit(input, limit, worker, output).
// Explores every interleaving of read, retire, write, consume and cancel for
// small streams. Each mutant breaks one MUST rule and must be caught.
// This is NOT compiled AttoLang conformance.
const assert = (ok, msg) => { if (!ok) throw Error(msg); };
const MUTANTS = ["no-limit", "completion-order", "free-slot-before-write",
  "blocked-write-hides-failure", "close-before-retire", "settle-before-close",
  "leave-output-open", "read-after-failure"];

function explore(outcomes, limit, capacity, consumer, cancellable, mut = "") {
  const n = outcomes.length, bad = new Set(), seen = new Set();
  let settled = 0;
  const flag = m => bad.add(m);
  // slots: admitted items not yet accepted by output, in input order;
  // each is {i, st} with st "run" | "ok" | "fail" | "gone".
  const init = { next: 0, slots: [], buf: [], out: [], closed: false,
    aborting: "", failed: false, result: "" };
  const work = [init];
  while (work.length) {
    const s = work.pop(), key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    const running = s.slots.filter(x => x.st === "run").length;
    if (s.slots.length > limit) flag("more than limit items held");
    if (s.next - s.out.length > limit + capacity) flag("stage buffered beyond its bound");
    if (s.out.concat(s.buf).some((v, k) => v !== k)) flag("output not an input-order prefix");
    if (s.closed && running) flag("output closed before children retired");
    if (s.result) {
      settled++;
      if (running) flag("settled before children retired");
      if (!s.closed) flag("settled with output open");
      if (s.result === "ok" && s.out.length + s.buf.length !== n) flag("lost an item on success");
      if (s.result === "ok" && s.failed) flag("failure reported as success");
    }
    const step = f => { const t = structuredClone(s); f(t); work.push(t); };
    const before = work.length;
    if (!s.result) {
      const anyFail = s.slots.some(x => x.st === "fail");
      if (s.aborting) {
        if (!running || mut === "close-before-retire") {
          if (!s.closed && mut !== "leave-output-open") step(t => { t.closed = true; });
          if (s.closed || mut === "leave-output-open" || mut === "settle-before-close")
            step(t => { t.result = t.aborting; });
        }
      } else {
        const blocked = s.slots[0]?.st === "ok" && s.buf.length >= capacity;
        if (anyFail && !(mut === "blocked-write-hides-failure" && blocked))
          step(t => { t.aborting = "fail"; });
        if (cancellable) step(t => { t.aborting = "cancel"; });
        const mayRead = !anyFail || mut === "read-after-failure";
        if (s.next < n && mayRead && (s.slots.length < limit || mut === "no-limit"))
          step(t => {
            if (anyFail) flag("read after an observed failure");
            t.slots.push({ i: t.next++, st: "run" });
          });
        const at = mut === "completion-order" ? s.slots.findIndex(x => x.st === "ok")
          : s.slots[0]?.st === "ok" ? 0 : -1;
        if (at >= 0 && (s.buf.length < capacity || mut === "free-slot-before-write") && !anyFail)
          step(t => { t.buf.push(t.slots.splice(at, 1)[0].i); });
        if (s.next === n && !s.slots.length) {
          if (!s.closed) step(t => { t.closed = true; });
          else step(t => { t.result = "ok"; });
        }
      }
    }
    s.slots.forEach((x, k) => {
      if (x.st !== "run") return;
      // A cancelled child may still fail on its own before observing the request.
      step(t => {
        t.slots[k].st = s.aborting ? "gone" : outcomes[x.i];
        if (outcomes[x.i] === "fail" && !s.aborting) t.failed = true;
      });
    });
    if (consumer && s.buf.length) step(t => { t.out.push(t.buf.shift()); });
    // No enabled step: legal only when settled, or when an absent consumer
    // leaves a healthy stage backpressured.
    if (work.length === before && !s.result) {
      if (s.slots.some(x => x.st === "fail")) flag("failure hidden by a blocked write");
      else if (consumer) flag("stuck with a live consumer");
    }
  }
  return { states: seen.size, settled, bad };
}

function sweep(mut = "") {
  let states = 0, settled = 0;
  const bad = new Set();
  for (let n = 0; n <= 4; n++) for (let mask = 0; mask < 1 << n; mask++) {
    const outcomes = Array.from({ length: n }, (_, i) => (mask >> i) & 1 ? "fail" : "ok");
    for (const limit of [1, 2, 3]) for (const capacity of [1, 2])
      for (const consumer of [true, false]) for (const cancellable of [false, true]) {
        const r = explore(outcomes, limit, capacity, consumer, cancellable, mut);
        states += r.states; settled += r.settled;
        r.bad.forEach(b => bad.add(b));
      }
  }
  return { states, settled, bad: [...bad] };
}

const base = sweep();
assert(base.bad.length === 0, `channel stage: ${base.bad.join("; ")}`);
assert(base.settled > 0, "channel stage never settled");
const killed = {};
for (const m of MUTANTS) {
  const r = sweep(m);
  assert(r.bad.length > 0, `mutant survived: ${m}`);
  killed[m] = r.bad[0];
}
const summary = { states: base.states, settled: base.settled, killed };
console.log(JSON.stringify(summary));
export default summary;
