// MODEL_ONLY: independent BigInt reference; no compiler lowering is executed.
// Exact quotient guard: for |b|>0, |a|*|b| <= L iff |a| <= floor(L/|b|).
// L is 2^(w-1) for opposite signs, otherwise 2^(w-1)-1. Zero fits.
function verifySignedMultiply() {
  const abs = x => x < 0n ? -x : x;
  const bounds = width => { const m = 1n << BigInt(width - 1); return [-m, m - 1n]; };
  const guard = (a,b,width) => {
    if (a === 0n || b === 0n) return true;
    const [lo,hi] = bounds(width);
    const limit = (a < 0n) !== (b < 0n) ? -lo : hi;
    return abs(a) <= limit / abs(b);
  };
  function check(a,b,width,stats) {
    const [lo,hi] = bounds(width);
    if (a < lo || a > hi || b < lo || b > hi) throw Error("operand outside domain");
    const product = a*b;
    const expected = lo <= product && product <= hi;
    if (guard(a,b,width) !== expected) throw Error(`guard mismatch ${width}: ${a},${b}`);
    stats.cases++;
    if (expected) stats.fit++; else stats.overflow++;
  }
  const results = [];
  for (const width of [4,8,10]) {
    const [lo,hi] = bounds(width);
    const stats = {width,cases:0,fit:0,overflow:0};
    for(let a=lo;a<=hi;a++) for(let b=lo;b<=hi;b++) check(a,b,width,stats);
    if (stats.cases !== 2**(2*width) || !stats.fit || !stats.overflow) throw Error("incomplete exhaustive domain");
    results.push(stats);
  }
  const [lo,hi] = bounds(64);
  const factors = new Set([1n,2n,3n,5n,7n,11n,31n,63n,127n,255n,257n,65535n,65537n,3037000499n,3037000500n,hi,-lo]);
  for(let i=1n;i<63n;i++) {
    const p=1n<<i;
    for(const d of [-1n,0n,1n]) if(p+d>0n) factors.add(p+d);
  }
  const pairs = new Map();
  function add(a,b) {
    if(a>=lo && a<=hi && b>=lo && b<=hi) pairs.set(`${a},${b}`,[a,b]);
  }
  for(const f of factors) for(const bs of [-1n,1n]) {
    const b=bs*f;
    if(b<lo || b>hi) continue;
    add(0n,b); add(b,0n);
    for(const as of [-1n,1n]) {
      const lim = as !== bs ? -lo : hi;
      const q = lim/f;
      for(const d of [-1n,0n,1n]) {
        if(q+d<0n) continue;
        const a=as*(q+d);
        add(a,b); add(b,a);
      }
    }
  }
  const stats={width:64,cases:0,fit:0,overflow:0};
  for(const [a,b] of pairs.values()) check(a,b,64,stats);
  if(stats.cases<1000 || !stats.fit || !stats.overflow) throw Error("incomplete boundary domain");
  results.push(stats);
  // Negative controls distinguish the asymmetric signed limits and strictness.
  if (!guard(lo,1n,64) || guard(lo,-1n,64) || !guard(hi,1n,64) || guard(hi,2n,64) || !guard(lo,0n,64)) throw Error("negative control failure");
  const wrongSymmetricLimit = (a,b) => abs(a) <= hi/abs(b);
  if(wrongSymmetricLimit(lo,1n) === guard(lo,1n,64)) throw Error("symmetric mutant survived");
  const wrongStrict = (a,b) => abs(a) < hi/abs(b);
  if(wrongStrict(hi,1n) === guard(hi,1n,64)) throw Error("strict mutant survived");
  return results;
}
for (const row of verifySignedMultiply()) console.log(JSON.stringify(row));
