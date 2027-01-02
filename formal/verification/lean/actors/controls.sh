#!/usr/bin/env bash
# Breaks one rule of the model at a time and requires the proofs to fail.
# A control that still builds means the theorems do not depend on that rule.
set -uo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
control() { # name, file, theorem that must fail, python replacement pair
  local d=$work/$1
  mkdir -p "$d"
  cp -R AttoActors AttoActors.lean lakefile.toml lean-toolchain "$d"
  python3 - "$d/AttoActors/$2" "$4" "$5" <<'PY' || { echo "BAD CONTROL $1"; return 1; }
import sys
path, old, new = sys.argv[1:]
text = open(path).read()
sys.exit("pattern found %d times" % text.count(old)) if text.count(old) != 1 else open(path, "w").write(text.replace(old, new))
PY
  (cd "$d" && lake build "AttoActors.$3" >"$d/log" 2>&1) && { echo "NOT CAUGHT $1"; return 1; }
  grep -q "error: AttoActors/$3.lean" "$d/log" || { echo "WRONG FAILURE $1"; tail -5 "$d/log"; return 1; }
  echo "caught $1"
}
run() { control "$@" || touch "$work/failed"; }
run no-rollback Machine.lean Rules 'live := x.committed, running := none, parked := []' 'running := none, parked := []' &
run failed-turn-publishes Machine.lean Rules 'parked := [], staged := [] }, [])' 'parked := [], staged := [], sent := x.sent ++ x.staged }, x.staged)' &
run suspended-not-counted Machine.lean Suspension 'if x.parked.length < p.limit a then' 'if 0 < p.limit a then' &
run ticket-reused Machine.lean Suspension 'nextTicket := x.nextTicket + 1' 'nextTicket := x.nextTicket' &
wait
run failure-keeps-frames Machine.lean Suspension 'running := none, parked := [], staged := []' 'running := none, staged := []' &
run cancel-keeps-frame Machine.lean Suspension '| some _ => some ({ x with parked := remove t x.parked }, [])' '| some _ => some (x, [])' &
run independence-ignores-targets Independence.lean Independence 'l.actor :: (published p c l).map (·.1)' '[l.actor]' &
run stores-unchecked Heap.lean Heap 'if g me (mem i) then (fun j' 'if true then (fun j' &
wait
run loads-unchecked Heap.lean Heap 'if g me (mem i) then some (mem i).val' 'if true then some (mem i).val' &
run send-keeps-object Ownership.lean Ownership '| .atCommit => some (set w a { w.at_ a with live := (w.at_ a).live.erase o,' '| .atCommit => some (set w a { w.at_ a with live := (w.at_ a).live,' &
run receive-keeps-mail Ownership.lean Ownership '| o :: rest => some (set w a { w.at_ a with live := (w.at_ a).live ++ [o], inbox := rest })' '| o :: _ => some (set w a { w.at_ a with live := (w.at_ a).live ++ [o] })' &
run turn-mail-reversed Machine.lean Delivery 'staged := x.staged ++ [(b, m)]' 'staged := (b, m) :: x.staged' &
run mail-arrives-reversed Machine.lean Delivery 'inbox := (c b).inbox ++ mailFor b out' 'inbox := (c b).inbox ++ (mailFor b out).reverse' &
wait
run budget-off-by-one Supervision.lean Supervision 'if live.length < B then' 'if live.length ≤ B then' &
run charge-not-kept Supervision.lean Supervision 'then some (now :: live) else none' 'then some live else none' &
run expired-charge-counts Supervision.lean Supervision 'let live := charges.filter (fun t => now < t + W)' 'let live := charges.filter (fun t => now ≤ t + W)' &
run parent-round-too-short Supervision.lean Supervision '| k + 1 => (B + 1) * round B waits run k + waits' '| k + 1 => B * round B waits run k + waits' &
wait
[ ! -e "$work/failed" ]
