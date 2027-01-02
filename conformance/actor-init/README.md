# Actor initialization conformance

These fixtures target the proposed integer profile of [grouped actor spawn](../../language/actor-spawn-options-v1.md). Both actors declare fields in `state { ... }` and access them through `handle_state`. The plain spawns in the snapshot case isolate initialization. A harness must supply an authorized supervisor. These fixtures alone cannot certify explicit supervisor selection or guest execution on any backend.

These files retain the Java fixture spellings `self.end()` and `if mail.value == 0; do`. The canonical EBNF recognizer does not accept those two forms. Distinguish a direct run of the fixture from a backend-specific adaptation. The [supervisor selection notes](../../language/actor-spawn-options-v1.md#selecting-the-supervisor) distinguish Java's `supervisor = workers;` option from the interim supervisor receiver syntax.

| Input | Test procedure | Expected result |
| --- | --- | --- |
| `snapshot.atto` | Execute unchanged. The caller changes its local step between spawns. | Standard output equals `42\|49` with no newline. |
| `reject.tsv` | For each independent row, replace all literal occurrences of column 1 in the original snapshot with column 2. Split on tabs, preserving empty fields. Require at least one substitution. | Parsing or checking fails with the diagnostic substring in column 3 before any execution. |
| `restart.atto` | Link Counter as a permanent child under a one-for-one supervisor. Set seed to 40, then mutate the caller's input map to 99 before starting. Send 4, then 0 to trigger division by zero. Wait for a fresh incarnation to become ready and send 2 through the original reference. | First reply 44, second incarnation replies 46. The committed 44 survives the crash. A reset to the seed would incorrectly produce 42. |
| [`restart.json`](restart.json) | Exercise the queued mail variant below with the same actor. | Replies in order are 44, 46, 49 and 50. The failed message has no successful reply. |

Additional cases derived from `snapshot.atto` follow.

- Replace `define actor` with `define isoactor`. Require identical output.
- Wrap the assignment to `s.count` in `if data.step != 2; do ... fi` so the first worker leaves its required field uninitialized. The first READY must fail. No successful DATA result may escape from that worker.
- Add `fnc mark(int n): int { stdio.stdout.write(n); return n; }` at file scope. In the first spawn only, replace `step = step; seed = 40;` with `step = mark(step); seed = mark(40);`. Require `24042|49`, proving source order and exactly one evaluation.

## Restart with queued mail

Use a controlled schedule and one receive at a time. Bind the supervisor's inputs before changing the caller's seed. Wait for the +4 turn to commit. Admit 0, 2 and 3 in order with dispatch paused, then resume. The zero fails once. Require one replacement, a different generation, and no change to the logical reference. After READY the two unstarted messages must run in order. Send +1 through the original reference after receiving both replies. Check the [expected trace](restart.json) against the guest.

For the rollback variant insert `s.total = s.total + 100;` immediately before the division inside the failing step. The trace must be unchanged. The replacement restores the committed 44 after initialization. A separately admitted child with seed 40 still replies 42 to its first +2. This distinguishes [recovery](../../spec/18-runtime-guarantees.md#restarting-a-failed-actor) from a fresh admission.

An implementation must also reject a stale completion for the failed generation and return `TERMINATED` for sends through the old reference after final termination. Record these observations separately from the reply values. A source-only contract check cannot prove runtime behavior.

The separate [configuration fixture](config.atto) requires the experimental
config extension. The child inherits only step and label and receives trace
explicitly. The expected output is `hello!true42`. Binding the parent's
unrelated key implicitly would violate the child's closed schema.
