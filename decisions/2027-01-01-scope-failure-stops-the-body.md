# Decision 2027-01-01: a failing child also stops the scope body

**Status:** Accepted by the language owner on 2027-01-01. Rule 1 is the owner's
ruling. Rules 2 to 6 are its consequences.

## Rule

```atto
task scope {
  val Future<int> c = task { return load(); };   // throws
  val int x = readch never;                      // the body is stopped here
}                                                // the scope throws what load() threw
```

1. When a child of a `task scope` fails, the scope's own body is stopped as well
   as the other children.
2. The body stops at the wait it is in, or at its next one. A loop that does not
   wait stops when it next yields to the scheduler. The pending operation is
   withdrawn as it is for a cancelled task: a stopped read MUST NOT take an item.
3. The body unwinds like a cancelled task. Its `defer` and `finally` blocks run
   once, newest first. A `catch`, `recover` or `trap` inside the body does not see
   the stop. Cleanup that had already begun runs to its end.
4. The scope ends after every child has retired, and throws the child's failure.
   It can be caught outside the scope. A failure during the body's cleanup is
   attached to it. An error that only follows from the failure, such as the
   cancellation of a sibling that the body awaits, MUST NOT replace it.
5. A result that is ready is delivered first. A body that awaits the failed child
   itself can therefore catch that failure, and is stopped at its next wait.
6. In nested scopes, a failure stops the body of the scope it belongs to, with
   every scope open inside that body.

Cancelling a child is not a failure, and does not stop the body.

## Why

The other children were already cancelled, but a body waiting for a channel or a
Future was not. It could wait forever, and the failure was never reported.

## Consequences

- An accept loop in a plain `task scope` ends when one session fails. A server
  that must go on handles errors inside each session's task.
- Code after a wait in the body no longer runs once a child has failed. The scope
  already threw in that case, so its caller sees no difference.

## Not decided here

- What a deadline on a scope does to a waiting body.
- `task scope supervise`, which the Java and Graal compilers accept. There a
  child's failure stops neither the siblings nor the body.

## Conformance

A backend that supports `task scope` needs a guest program for each of these:

- a body waiting on a channel, a Future, a `select` and a sibling;
- cleanup order, and cleanup that itself waits;
- `catch` and `trap` that do not see the stop;
- nested scopes;
- a later item that the stopped read did not take.

## Support

| Backend | State |
| --- | --- |
| Java, Graal | Supported, with guest tests (`TaskScopeFailureTest`) |
| rs, LLVM, Cranelift, .NET | Not checked for this decision |
