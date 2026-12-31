// Bounded, source-free reference for language/std-async-composition-v1.md.
// Exhaustively explores small instances. Each mutant breaks one MUST rule
// and must be caught (killed). This is NOT compiled AttoLang conformance.
const assert = (ok, msg) => { if (!ok) throw Error(msg); };

// ---------------------------------------------------------------------------
// 1. map_limit / parallel_limit: admission, ordering, fail-fast, retirement.
//    Item outcome: "ok" | "fail". Events: admit next, retire one active child.
// ---------------------------------------------------------------------------
const MAP_MUTANTS = ["no-limit", "admit-after-failure", "publish-before-retire",
  "completion-order", "no-sibling-cancel", "last-failure-wins"];

function exploreMapLimit(outcomes, limit, mut = "") {
  const n = outcomes.length;
  let states = 0, published = 0;
  const violations = [];
  const flag = msg => { if (!violations.includes(msg)) violations.push(msg); };
  const clone = s => ({ ...s, active: s.active.slice(), cancelled: s.cancelled.slice(),
    done: s.done.slice(), order: s.order.slice() });

  function tryPublish(s) {
    if (s.result) return;
    if (s.failure >= 0) {
      if (s.active.length === 0 || mut === "publish-before-retire") {
        if (s.active.length) flag("published before every admitted child retired");
        s.result = { kind: "fail", index: s.failure };
      }
    } else if (s.done.length === n && s.active.length === 0) {
      const values = mut === "completion-order" ? s.order.slice() : [...Array(n).keys()];
      s.result = { kind: "ok", values };
    }
  }

  function walk(s) {
    states++;
    if (s.active.length > limit) flag("active children exceed limit");
    if (s.failure >= 0 && s.active.some(i => !s.cancelled.includes(i) && i < s.admittedBeforeFailure)) {
      flag("siblings not cancelled after first failure");
    }
    if (s.result) {
      published++;
      if (s.result.kind === "fail" && s.result.index !== s.firstObserved) flag("wrong primary failure");
      if (s.result.kind === "ok" && s.result.values.some((v, i) => v !== i)) flag("results not in input order");
      return;
    }
    const underBound = s.active.length < limit || (mut === "no-limit" && s.active.length <= limit);
    if (s.next < n && underBound && (s.failure < 0 || mut === "admit-after-failure")) {
      const t = clone(s);
      if (t.failure >= 0) flag("admitted after first failure");
      t.active.push(t.next++);
      tryPublish(t);
      walk(t);
    }
    for (const i of s.active) {
      // A cancelled sibling whose work fails may still retire as a genuine
      // failure (it failed before observing cancellation): explore both.
      const raced = s.cancelled.includes(i) && outcomes[i] === "fail" ? [true, false] : [false];
      for (const failedAnyway of raced) {
      const t = clone(s);
      t.active = t.active.filter(x => x !== i);
      if (t.cancelled.includes(i) && !failedAnyway) {
        // cancelled sibling retires without a value
      } else if (outcomes[i] === "fail") {
        if (t.failure < 0 || mut === "last-failure-wins") {
          if (t.failure < 0) {
            t.firstObserved = i;
            t.admittedBeforeFailure = t.next;
            if (mut !== "no-sibling-cancel") t.cancelled = [...t.active];
          }
          t.failure = i;
        }
      } else {
        t.done.push(i);
        t.order.push(i);
      }
      tryPublish(t);
      walk(t);
      }
    }
  }

  const init = { next: 0, active: [], cancelled: [], done: [], order: [],
    failure: -1, firstObserved: -1, admittedBeforeFailure: 0, result: null };
  tryPublish(init);
  walk(init);
  if (published === 0) flag("never published");
  return { states, published, violations };
}

// ---------------------------------------------------------------------------
// 2. all_settled / any classification over input outcomes and arrival order.
//    Outcome: "ok" | "fail" | "cancel" | "panic".
// ---------------------------------------------------------------------------
const SETTLE_MUTANTS = ["settle-panic", "completion-order-settle",
  "cancel-as-failure", "any-hides-panic", "any-all-cancel-fails"];

function permutations(xs) {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)])
    .map(p => [x, ...p]));
}

function allSettled(outcomes, arrival, mut = "") {
  const slots = new Array(outcomes.length);
  const seen = [];
  for (const i of arrival) {
    const o = outcomes[i];
    if (o === "panic" && mut !== "settle-panic") return { escaped: i };
    const v = o === "ok" ? "Ok" : o === "cancel"
      ? (mut === "cancel-as-failure" ? "Err" : "Err(#cancelled)") : "Err";
    slots[i] = v;
    seen.push(v);
  }
  return { values: mut === "completion-order-settle" ? seen : slots };
}

function anyOf(outcomes, arrival, mut = "") {
  let cancels = 0;
  for (const i of arrival) {
    const o = outcomes[i];
    if (o === "ok") return { value: i };
    if (o === "panic" && mut !== "any-hides-panic") return { escaped: i };
    if (o === "cancel") cancels++;
  }
  if (cancels === outcomes.length && mut !== "any-all-cancel-fails") return { cancelled: true };
  return { allFailed: true };
}

function checkSettle(mut = "") {
  const kinds = ["ok", "fail", "cancel", "panic"];
  const violations = [];
  let cases = 0;
  for (let n = 1; n <= 3; n++) {
    const vectors = [];
    (function gen(prefix) {
      if (prefix.length === n) { vectors.push(prefix); return; }
      for (const k of kinds) gen([...prefix, k]);
    })([]);
    for (const outcomes of vectors) {
      for (const arrival of permutations([...Array(n).keys()])) {
        cases++;
        const s = allSettled(outcomes, arrival, mut);
        const firstPanic = arrival.find(i => outcomes[i] === "panic");
        if (firstPanic !== undefined) {
          if (s.escaped !== firstPanic) violations.push("all_settled settled a panic");
        } else {
          const expected = outcomes.map(o => o === "ok" ? "Ok" : o === "cancel" ? "Err(#cancelled)" : "Err");
          if (JSON.stringify(s.values) !== JSON.stringify(expected)) violations.push("all_settled order/classification");
        }
        const a = anyOf(outcomes, arrival, mut);
        const firstOk = arrival.find(i => outcomes[i] === "ok");
        const okIdx = arrival.indexOf(firstOk);
        const panicIdx = firstPanic === undefined ? Infinity : arrival.indexOf(firstPanic);
        if (firstOk !== undefined && okIdx < panicIdx) {
          if (a.value !== firstOk) violations.push("any missed first success");
        } else if (firstPanic !== undefined) {
          if (a.escaped !== firstPanic) violations.push("any hid a panic");
        } else if (outcomes.every(o => o === "cancel")) {
          if (!a.cancelled) violations.push("any all-cancelled must cancel");
        } else if (!a.allFailed) violations.push("any all-failed");
      }
    }
  }
  return { cases, violations };
}

// ---------------------------------------------------------------------------
function checkStdAsyncComposition() {
  let states = 0, published = 0;
  const instances = [];
  for (let n = 0; n <= 4; n++) {
    for (let mask = 0; mask < (1 << n); mask++) {
      instances.push([...Array(n).keys()].map(i => (mask >> i) & 1 ? "fail" : "ok"));
    }
  }
  for (const outcomes of instances) {
    for (let limit = 1; limit <= 3; limit++) {
      const r = exploreMapLimit(outcomes, limit);
      assert(r.violations.length === 0,
        `map_limit ${JSON.stringify(outcomes)} limit=${limit}: ${r.violations[0]}`);
      assert(r.published > 0, "map_limit never published");
      states += r.states; published += r.published;
    }
  }
  const killedMap = Object.fromEntries(MAP_MUTANTS.map(m => [m, 0]));
  for (const mut of MAP_MUTANTS) {
    for (const outcomes of instances) {
      for (let limit = 1; limit <= 3; limit++) {
        if (exploreMapLimit(outcomes, limit, mut).violations.length) killedMap[mut]++;
      }
    }
  }
  const base = checkSettle();
  assert(base.violations.length === 0, `settle: ${base.violations[0]}`);
  const killedSettle = Object.fromEntries(SETTLE_MUTANTS.map(m => [m, checkSettle(m).violations.length]));
  for (const [m, k] of Object.entries({ ...killedMap, ...killedSettle })) {
    assert(k > 0, `mutant survived: ${m}`);
  }
  return { mapStates: states, mapPublications: published, settleCases: base.cases,
    killed: { ...killedMap, ...killedSettle } };
}

const summary = checkStdAsyncComposition();
console.log(JSON.stringify(summary));
export default summary;
