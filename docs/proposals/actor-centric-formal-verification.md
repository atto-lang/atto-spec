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

## Next steps, in order

1. Make every backend commit at every `await`, including one that does not pause.
   Every proof rule depends on it.
2. Generate the explorer's model from the compiler's checked intermediate form,
   so that a result is about the program and not a copy of it.
3. Compare traces from compiled programs with the model's allowed traces.
4. Add borrows, frozen sharing, child tasks and independent methods to the
   model.
5. Agree on syntax for invariants after a grammar review.
6. Only then design proof receipts. A receipt must name the claim, its
   assumptions, and the exact source, compiler, runtime and executable.

## Earlier work

[Rebeca](https://rebeca-lang.org/) verifies actor models by running each message
handler as one step, which leaves far fewer schedules to check. Published work
covers [partial-order and symmetry reduction](https://wiki.hh.se/ceres/index.php/Publications:Symmetry_and_partial_order_reduction_techniques_in_model_checking_Rebeca). Atto
receives can overlap at an `await`, so the reduction applies only to the work
between two awaits, and only once that is justified. `Independence.lean` proves
the swap fact such a reduction relies on, not the reduction.
