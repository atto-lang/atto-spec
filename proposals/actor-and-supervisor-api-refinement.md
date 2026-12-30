# Actor and supervisor API refinement

Discussion draft against atto-spec `6c0d0d0c`. All snippets illustrate proposed source. They do not establish compiler support. The accompanying edits to chapters 05 and 13 propose a source-breaking change. Migrate a direct payload parameter to `ActorMail<M> m` and replace payload reads with `m.value`.

## Keep one application entry point

```atto
define actor Foo as
  receive(ActorMail<int> m) -> void {
    log_value(m.value);
  }
end
```

Every actor handler must declare exactly one explicit `ActorMail<M>` parameter, including unary handlers. Reject bare payload parameters. The compiler must never insert an implicit envelope into a handler signature. The sender supplies M and the runtime delivers the envelope. If the actor declares `receives M`, require agreement with the envelope's payload type. For multiple operations, use a closed message union with exhaustive matching. Keep synchronous helper calls local to the actor's turn.

## Typed replies and ownership

Use [chapter 05](../spec/05-actors-and-state.md) for one-way admission and the [typed reply proposal](TYPED_ACTOR_REPLY_PROTOCOL_V1.md) for request modes. Standardize on Ack for the one-way receipt. Keep one send operation, with the message type selecting the result.

| Caller expression | Successful admission yields | Meaning |
| --- | --- | --- |
| `foo.send(7)` | `Ack` | Accepted into the mailbox |
| `directory.send(GetUser(7))` | `UnaryReply<User>` | One pending response |
| `index.send(Search(query))` | `ReplyStream<Hit>` | Bounded stream with terminal status |

```atto
val pending = directory.send(GetUser(7))?;
val user = (await pending.receive())?;
```

The first failure means no admission. The second may follow committed effects. Never resend automatically on timeout. Keep [m.respond_with](UNARY_ACTOR_RETURN_AND_REPLY_SUGAR_V1.md) for explicit unary replies and reject double settlement. An actor that needs to keep handling mail while waiting should use the adapter below.

An ordinary actor uses `m.respond_with(value)` for a unary request and `m.reply_stream()` for a stream request. A `unary` actor can return the reply directly when every accepted request declares the matching reply type. For example, given `GetUser` implementing `UnaryRequest<User>` and a synchronous lookup helper, the handler can return a User.

```atto
define unary actor UserDirectory as
  receive(ActorMail<GetUser> m) -> User {
    return lookup(m.value.id);
  }
end
```

The return stages a reply until successful turn completion. Reject explicit settlement in the same handler. One-way messages have no reply authority.

Resolve the [ownership question](../language/actor-isolation-types-v1.md) for local `send(take! job)` by returning `Err(Rejected<Job>{reason, value})` on refusal. The source binding stays consumed on both branches. The caller can recover the job exactly once from the error. Apply this only to definite pre-admission rejection. Check the whole graph for escaping loans and mutable aliases. A remote outcome of unknown admission cannot return ownership this way.

## Make observation usable inside receive

Keep [get_ready and get_done](../language/actor-spawn-ready-pipe-lifecycle-v1.md) for callers that can wait. Add two actor-local adapters, illustrated inside a coordinator whose inbox accepts WorkerDown and LookupFinished.

```atto
val watch = self.watch(worker, WorkerDown)?;
val delivery = self.pipe_to_self(pending.receive(), LookupFinished)?;
```

Each constructor maps a typed outcome into the coordinator's message union. Use a pure, non-suspending constructor with checked captures. No callback gets a reference to actor state. Both operations return a checked, cancellable registration. The example assumes a helper that can propagate registration errors.

- Watch uses the observed incarnation's terminal result, including an already completed result when authorized. It follows the same retirement barrier as get_done. A cleanup delay can therefore delay WorkerDown. Supervisor fault reporting is independent. The sanitized outcome confers no restart rights.
- Pipe maps success, cancellation or failure into one future turn. The coordinator remains free to process other mail. Correlate concurrent operations with an application request ID.
- Reserve bounded completion storage at registration. Refuse registration if exhausted. On completion, retain the result until ordinary DATA admission is possible, with fair scheduling and no CONTROL priority. Queue order begins at admission. Release the reservation on admission, cancellation or observer retirement.
- Cancellation and enqueue race for one decision. Return Cancelled or AlreadyEnqueued. Cancelling observation leaves the underlying operation alone. Discard pending deliveries on observer retirement. Never deliver an old completion to a replacement. No guarantee of processing after admission.

These are adaptations of [Erlang monitors](https://www.erlang.org/doc/system/ref_man_processes.html), [Akka watchWith](https://doc.akka.io/libraries/akka-core/current/typed/actor-lifecycle.html) and [pipeToSelf](https://doc.akka.io/libraries/akka-core/current/typed/interaction-patterns.html). [Pony's reference capabilities](https://www.ponylang.io/learn/tutorial/reference-capabilities/passing-and-sharing/) motivate the transfer checks. Keep Atto's existing ownership vocabulary.

## Actor-scoped timers

```atto
val retry = self.send_after(500ms, Retry())?;
val heartbeat = self.send_every(5s, Heartbeat())?;
heartbeat.cancel();
```

Each timer targets the creating incarnation. Check the message against its inbox type and deliver through ordinary `receive(ActorMail<M> m)`. A repeating payload must be safely reusable. Bound registrations and keep at most one pending tick per timer while the inbox is full. Cancellation prevents future admissions and leaves already admitted mail in place. Retirement cancels all outstanding timers.

## Configure recovery once

[Chapter 13](../spec/13-supervisor-hierarchies.md) already describes the strategies and restart limits in [OTP supervision](https://www.erlang.org/doc/system/sup_princ.html). Declare the supervisor's recovery policy with a `policy{ ... }` block. Parenthesized policy declarations are invalid. Method calls retain their usual parentheses.

```atto
define supervisor WorkerSupervisor as
  policy{
    strategy: #one_for_one,
    max_restarts: 3,
    within_ms: 10000
  }

  async on_start() -> void {
    await self.spawn_actor(Worker(), restart: #permanent);
  }
end
```

Choose `#one_for_one` for independent children, `#one_for_all` for a group that must restart together, or `#rest_for_one` when later children depend on earlier ones. The next example starts a store before a dependent worker.

```atto
define supervisor Service as
  policy{
    strategy: #rest_for_one,
    max_restarts: 3,
    within_ms: 10000
  }

  async on_start() -> void {
    await self.spawn_actor(Store(), restart: #permanent);
    await self.spawn_actor(Worker(), restart: #transient);
  }
end
```

Treat policy as immutable declaration metadata. Each awaited spawn registers the direct child and waits for READY. Capture a repeatable construction plan for restartable children. Reject replay of consumed constructor arguments. Allow an authorized factory for fresh resources. Retain `spawn Foo() under owner` outside the supervisor only with explicit spawn authority. Use `self.spawn_supervisor` for a nested policy.

Only the owning supervisor may use `self.children()`, `self.stop(child)` and `self.restart(child)` to inspect or manage its direct children. Management operations check the child's generation. A nested supervisor counts as one direct child. Keep imperative management outside the panic decision hook.

If Store fails, stop Worker, retire Store, start a fresh Store and wait for READY before starting a fresh Worker. If Worker alone panics, leave Store running. A normal Worker exit stays stopped. If initial startup fails, fence admissions, unwind started children in reverse order and fail startup to the parent.

For exceptional cases, replace imperative restart calls inside the [panic policy hook](../language/actor-failure-supervision-v1.md) with a single returned decision.

```atto
on_panic(ActorFailure f) -> Decision {
  if (is_configuration_error(f)) {
    return #escalate;
  }
  return #default;
}
```

Here is_configuration_error is an application predicate over sanitized failure metadata. The hook is optional, bounded and non-suspending. Never run both an automatic restart and a second hook action.

1. Fence shutdown first. Deliberate stops never trigger restarts. Capture fault metadata immediately and reserve one CONTROL record. Make the decision after cleanup or the cleanup deadline. Incomplete cleanup quarantines resources and escalates.
2. For a panic, evaluate the hook once. Absence means #default. Allow #stop or #escalate to override the default. A failing hook fails the supervisor once. Normal exits bypass this hook.
3. Apply permanent, transient or temporary eligibility, then expand the strategy in registration order. Temporary children in the affected span stop without replacement.
4. Charge one rolling budget unit per recovery attempt for the span, including failed attempts. Duplicate notices cost nothing. In the example, a fourth attempt inside ten seconds escalates before spawning. Use monotonic time and bounded backoff. The root follows its terminal policy.
5. Retire affected children in reverse order and restart in forward order. Recheck the shutdown fence before publication. Old physical references stay stale. A logical service lookup may return a fresh reference.

## First conformance cases

| Exercise | Required observation |
| --- | --- |
| Bare payload parameter on ordinary or unary receive | Reject and suggest an explicit ActorMail parameter |
| Brace-delimited policy block | Parse and preserve braces through formatting |
| Parenthesized policy declaration | Reject and suggest a policy block |
| Timer fires after actor replacement | No tick reaches the replacement |
| Full mailbox rejects a moved job | One recoverable owner, zero deliveries |
| Nested borrowed field in a message | Compile-time rejection |
| Reply times out, then arrives late | One terminal outcome, no automatic retry |
| Watch after exit, then restart target | One old-generation outcome |
| Observer restarts while completion waits for capacity | Reservation released, no delivery to replacement |
| Worker fails during Store recovery | Coalesce the old generation's notice, no duplicate restart |
| Shutdown during backoff | No replacement published |
| Actor tries to restart a watched peer | Authority error before lowering |

Start with an executable two-child recovery trace and the ownership rejection cases. Add observation adapters once completion capacity and cancellation races are tested. Defer general selective receive until a workload justifies scanning a bounded mailbox.
