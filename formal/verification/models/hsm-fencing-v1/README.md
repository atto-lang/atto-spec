# Explore migration races and report minimal stale-writer traces

Two candidates, one retained old owner, sequence 0–3, epochs 0 and 1. Exhaust reachable states under prepare, atomic compare-and-install, write and crash. Check single writer, monotone sequence, migration tag and old-owner exclusion on every edge. Crash forgets local state only. Store operations are assumed linearizable. No proof of liveness, physical storage atomicity, network consensus or unbounded epochs.

Run from this directory with Rust 1.85.1 or newer.

```sh
rustc --edition=2021 --test -Dwarnings explore.rs -o /tmp/explore
/tmp/explore --nocapture
```
