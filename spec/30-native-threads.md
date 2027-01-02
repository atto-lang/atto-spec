# 30 — Native threads

**Status: PROPOSED, 2026-12-31.** The owner has settled the form: `thread.create` and `run` (the word `spawn` is for actors), options in `with { … }`, and a compile error for a handle that is dropped without joining. The rest of this chapter is proposed. Older draft contracts describe a `thread.spawn`; this chapter replaces them.

A program normally needs no threads of its own: actors and Tasks already share the [worker pools](06-async-and-scheduling.md#worker-pools-and-boot-topology). A native thread is for long computation that should not occupy a worker, or for a library that must stay on one thread.

## Creating, running and joining

```atto
fnc count_primes(int limit): int {
  // runs on its own thread
}

susp fnc main(): int {
  let worker = thread.create(count_primes, 1000000) with {
    name = "primes";
    stack_size = 1024 * 1024;
  };
  let handle = worker.run();
  return await handle.join();
}
```

```text
thread.create(entry, argument) [with { options }]: Thread<R>
Thread<R>.run(): ThreadHandle<R>
ThreadHandle<R>.join(): Future<R>
```

1. `thread.create` describes a thread. It starts nothing.
2. `entry` names a function known at compile time. It takes one argument and does not suspend.
3. `argument` moves into the created thread.
4. `run` uses up the created thread and starts a real operating system thread. It MUST NOT run the work as a Task or inline instead.
5. `join` uses up the handle. It waits without blocking a worker, as every `await` does. Under [the 2026-12-22 decision](../decisions/2026-12-22-suspension.md) there is no `join_blocking`, and under the [suffix rule](06-async-and-scheduling.md#asynchronous-only-io) no separate `join_async`. The future is awaited where it is made.
6. Cancelling the wait does not stop the thread. Its result is then discarded.

## Options

Options follow the call in `with { … }`, as they do for [actors](05-actors-and-state.md). The clause may be left out.

| Option | Value | Without it |
| --- | --- | --- |
| `name` | A string of 1 to 15 bytes without a NUL. It is for debuggers and need not be unique. | The thread has no name of its own |
| `stack_size` | Bytes, as an `int`, from 256 KiB to 1 GiB. The runtime may round it up to whole pages. | The runtime's default |

- An unknown or repeated option is a compile error.
- A value outside the accepted range makes `run` fail. It is never changed to one that fits.

## Every thread is run and joined

A created thread and a handle each have one owner. Neither can be copied, sent to an actor, stored in a field or in actor state, or captured by a Task or closure.

On every path that leaves their scope normally, a created thread MUST have been run and a handle MUST have been joined. Anything else is a compile error.

An exception can still leave the scope between `run` and `join`. The thread then runs to its end and its result is discarded.

## Failures

`run` and `join` report failures as other operations of the prelude do: they throw an `Error`, and `trap!` gives a `Result` instead.

- `run` fails when an option is out of range, the thread limit is reached, or the operating system refuses. It does not wait for room. The argument is released.
- `join` fails when the thread's function threw or panicked. Other threads and actors go on.

```atto
match trap! await handle.join() over
  on Ok(count) -> { return count; }
  on Err(failure) -> { return -1; }
end
```

## Memory

A thread has its own heap and stack. It shares nothing with the thread that started it.

- The argument and the result may be `int`, `bool`, `string`, or an owned value built only from those.
- Borrows, actor state, actor references, closures, Futures and shared values are rejected at compile time.
- All memory of the thread is released when it ends, except its result, which is kept until `join` takes it.

`Arc`, locks and thread-local values are left to a later chapter.

## Limits

- Every thread counts against the memory space's thread limit until it has ended.
- The default limit leaves no room for extra threads, so a program gets them only when whoever starts it allows them.
- Untrusted code cannot start threads ([chapter 08](08-isolation-and-permissions.md)). A tenant VM refuses `thread.create`, whatever its limit.
- No thread is killed while the program goes on. A program that ends by itself first waits for its threads.
- A program told to stop from outside, such as by `SIGTERM`, does not wait. The process ends, and its threads with it.
