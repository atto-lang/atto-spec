import assert from "node:assert/strict";

// Two waiters, two attempts, one lifetime. P = pending, W = delivered,
// C = withdrawn, F = failed. Only one registration per waiter.
function explore(mutant = "") {
  const seen = new Set();
  const queue = [{phase:"empty", epoch:0, slots:"--", commits:0, stale:false}];
  let edges = 0;
  while (queue.length) {
    const s = queue.pop();
    const id = JSON.stringify(s);
    if (seen.has(id)) continue;
    seen.add(id);
    const {phase, epoch, slots, commits} = s;
    assert.ok(!s.stale && commits <= 1, "publication");
    assert.ok(!slots.includes("P") || ["active","draining"].includes(phase), "lost wake");
    assert.ok(!slots.includes("W") || commits === 1, "partial visibility");
    assert.ok((slots.match(/P/g) ?? []).length <= 1, "capacity");
    function step(update) { edges++; queue.push({...s,...update}); }
    if (phase === "closed") continue;
    step({phase:"closed", slots:slots.replaceAll("P","C")});
    if (phase === "empty" && epoch < 2) step({phase:"active",epoch:epoch+1});
    if (phase === "active") {
      step({phase:"draining"});
      for (let attempt=1; attempt<=epoch; attempt++) {
        if (attempt !== epoch && mutant !== "stale") continue;
        step({phase:"ready", commits:commits+1, stale:attempt!==epoch,
              slots:mutant==="lost" ? slots : slots.replaceAll("P","W")});
      }
    }
    if (phase === "draining") step({phase:"empty",slots:slots.replaceAll("P","F")});
    if (phase === "ready" && mutant === "duplicate") step({commits:commits+1});
    for (let i=0;i<2;i++) {
      const set = x => step({slots:slots.slice(0,i)+x+slots.slice(i+1)});
      if (slots[i] === "P") set("C");
      if (phase === "active" && slots[i] === "-" && (!slots.includes("P") || mutant==="overflow"))
        set(mutant==="partial" ? "W" : "P");
    }
  }
  return {states:seen.size, edges};
}
console.log(explore());
for (const m of ["duplicate","lost","overflow","stale","partial"])
  assert.throws(() => explore(m), assert.AssertionError, m);
