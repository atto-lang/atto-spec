import assert from "node:assert/strict";

// Atomic events, no timing assumptions. Each position owns a capture until
// success or cancellation and owns a result from success until retirement.
function explore(width, defect = "") {
  const pending = [{phase:Array(width).fill("idle"), drops:Array(width).fill(0),
                    stop:false, published:false}];
  const seen = new Set();
  let complete = 0;
  for (const s of pending) {
    const key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    const done = s.phase.every(p => p === "retired");
    assert.ok(!s.published || done, "early publication");
    s.drops.forEach((n,i) => assert.equal(n, Number(s.phase[i] === "retired"), "ownership"));
    if (s.published) { complete++; continue; }
    if (done || (defect === "early" && s.stop)) pending.push({...s,published:true});
    if (!done && !s.stop) pending.push({...s,stop:true}); // parent cancellation
    s.phase.forEach((p,i) => {
      function move(next, stop=s.stop, drops=0) {
        const t = structuredClone(s);
        t.phase[i] = next;
        t.stop = stop;
        t.drops[i] += drops;
        pending.push(t);
      }
      if (p === "retired") return;
      if (p === "cleanup") {
        move("retired",s.stop,defect === "double" ? 2 : defect === "leak" ? 0 : 1);
      } else if (s.stop || p === "ready") {
        move("cleanup");
      } else if (p === "idle") {
        move("running");
      } else {
        move("ready");
        move("cleanup",true); // escaping failure or try_join Err
      }
    });
  }
  assert.equal(complete,2); // cancellation/failure and success
  return seen.size;
}
for (const n of [2,3,4]) console.log("join retirement", n, explore(n), "states");
assert.throws(() => explore(2,"early"), /early publication/);
for (const bug of ["leak","double"]) assert.throws(() => explore(2,bug), /ownership/);
