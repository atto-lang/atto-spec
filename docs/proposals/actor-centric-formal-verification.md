# Verifying programs one actor at a time (draft proposal)

AI-assisted and not normative. This is the single copy of the proposal. The
copies in other repositories now cover only their own work and link here.

## Why actors

An actor has its own heap, typed messages in and out, and state that only its
own turns can change. That limits what a proof about one actor must consider.
Classes, structs and functions can be verified too. The actor boundary mainly
removes reasoning about who else might hold a pointer.

It does not remove reasoning about overlap. Actors are concurrent by default,
and several receives of one actor may be in progress. `serial` stops receives
from overlapping, but a failure after an `await` still leaves the work committed
there. Every `await` commits, by
[decision](../../proposals/await-commit-boundary-v1.md).

## What exists

| Piece | Where | What it shows |
|---|---|---|
| Proofs about a model of actors | [`lean/actors`](https://github.com/atto-lang/atto-spec/tree/main/formal/verification/lean/actors) | Rules for actor invariants, isolation of heaps, one holder for a moved object, one-time wake-ups, message order, and when two steps can be swapped |
| Proofs about restart budgets | [`Supervision.lean`](../../formal/verification/lean/actors/AttoActors/Supervision.lean) | The limit of one budget, and that [growing windows](../../decisions/2027-01-01-growing-restart-windows.md) let nested supervisors stop a crash loop |
| Supervision explorer | atto-model-checker.rs, `--supervision` | Every schedule of six small trees: restarts, escalation and shutdown |
| Schedule explorer | [atto-model-checker.rs](https://github.com/atto-lang/atto-model-checker.rs#actor-models), `--actors` | Every schedule of one small model, with the shortest failing one |
| Programs | [`fixtures/actor-turns`](https://github.com/atto-lang/atto-platform-conformance/tree/main/fixtures/actor-turns) in atto-platform-conformance | What real backends do for the same small cases |

**Nothing yet connects the first two to the third.** The models are written by
hand. No result here is a proof about a compiled program, no backend is shown to
follow the model, and none of this produces proof receipts.

## What a proof about an actor needs

- The invariant holds after `init` and at every commit, for every message the
  type allows, including invalid values and overflow.
- After an `await`, a receive in an ordinary actor may assume only the
  invariant. What it read before may be out of date.
- Arrival order, duplicate delivery and restart are stated as assumptions or
  handled.
- Safety for one actor says nothing about deadlock, progress or agreement
  between actors. Those need assumptions about the scheduler and mailboxes, and
  separate proofs.

A model with named states, such as an order that is created, paid, then shipped,
is one useful way to write an invariant. It is not required.

## State machines

There are four forms. They should share one check of the graph: every state can be
reached, every edge leads to a declared state, and nothing leaves a final state.

| Form | What it describes | Today (2027-01-01) |
|---|---|---|
| `define state_machine` | An owned value that changes state when it is moved | Cranelift compiles it for whole-number fields, behind a separate option |
| `define machine` | A graph with named events | Proposal only |
| `state machine as` | The behaviour of one actor | Java, Graal and Rust check the graph, then refuse to compile it |
| `define protocol` | The order of messages between two actors | Unary protocols run on some backends |

The first two overlap. One checker and one model can serve both, whichever spelling
stays.

## What to take from other languages

| Language | Worth taking | Not taken |
|---|---|---|
| [Rattle](https://github.com/anthropics/rattle) | Prove about the compiler's checked intermediate form, and list what is trusted. Its README names liveness and distributed systems as open questions, which is where actors can add something | Its own proof assistant. A proof for every addition and index |
| Blood | Model checking and repeatable schedules next to ordinary tests, and types with a condition, such as a month from 1 to 12. Read from [a write-up](https://flaviocopes.com/blood/), not from its source | |
| [Goose](https://github.com/aardappel/goose) | Threads that share no memory and pass flat values, so data races cannot be written. Lifetimes are worked out without annotations | No heap at all |
| Rust | Ownership, and tools such as Loom that test the interleavings of small programs | |

[Goose for Go](https://github.com/tchajed/goose) is a different project. It translates
Go into a model that can be proved about, which is close to step 2 below.

## Next steps, in order

1. Make every backend commit at every `await`, including one that does not pause.
   Every proof rule depends on it.
2. Generate the explorer's model from the compiler's checked intermediate form,
   so that a result is about the program and not a copy of it.
3. Compare traces from compiled programs with the model's allowed traces.
4. Add borrows, frozen sharing, child tasks and independent methods to the
   model.
5. Agree on syntax for invariants after a grammar review. `atto test` could then
   explore the schedules of a declared machine or supervisor.
6. Only then design proof receipts. A receipt must name the claim, its
   assumptions, and the exact source, compiler, runtime and executable.

## Earlier work

[Rebeca](https://rebeca-lang.org/) verifies actor models by running each message
handler as one step, which leaves far fewer schedules to check. Published work
covers [partial-order and symmetry reduction](https://wiki.hh.se/ceres/index.php/Publications:Symmetry_and_partial_order_reduction_techniques_in_model_checking_Rebeca). Atto
receives can overlap at an `await`, so the reduction applies only to the work
between two awaits, and only once that is justified. `Independence.lean` proves
the swap fact such a reduction relies on, not the reduction.
