# Failure capability interfaces: Throwable, Raisable, Panicable (AttoLang v1 candidate)

**Status:** normative candidate; **not** a claim of public playground shipment or backend parity. The independently pinned public playground Wasm artifact still rejects ordinary `throw`. The newer Rust/Wasm browser source compiler has now executed a restricted built-in `Error` throw and checked `throws(Error)`, `raises(Error)` and `panics(Error)` bounds on top-level functions, methods and actor receiver heads. Source `raise`/`panic` operations, user-defined nominal interfaces, Error subclass transport, recovery and supervisor CONTROL dispatch remain unsupported; an actor receive handler with any potential escaping failure is deliberately rejected.

## Core nominal contracts

The core library exposes three distinct, nominal, marker **interfaces**:

```atto
// Informative core declarations. User source imports these, never redefines them.
define pub interface Throwable as
end

define pub interface Raisable as
end

define pub interface Panicable as
end

// Built-in Error implements all three for existing source compatibility.
define pub class Error implements Throwable, Raisable, Panicable as
  // Core error identity, message and optional explicit trace capture.
end
```

No user-defined type can masquerade as these compiler/core types via a same-named local declaration. Marker interfaces carry no methods in v1; they are **not** runtime control signals. A subclass of `Error` inherits its three interfaces under normal nominal inheritance. Separate interface names allow the compiler to check each effect independently, and future library-defined families can refine the model without conflating unwind behavior.

**The interface decides (owner ruling, 2026-12-31).** The operand of `throw`, `raise` or `panic` must statically implement the matching interface. `Error` and its subclasses do; any other class does if it declares the interface or inherits it. This replaces the earlier rule that also required `Error` ancestry. No structural duck typing, numeric/string auto-conversions, or hidden boxing.

| Source operation | Statically required type | Control flow |
| --- | --- | --- |
| `throw value;` | `value : Throwable` | Nearest eligible `catch` or caller-side `trap`, then only if unhandled `recover` |
| `raise value;` | `value : Raisable` | Bypass `catch`/`trap`; eligible `recover` |
| `panic value;` | `value : Panicable` | Bypass `catch`/`trap`/`recover`; supervisor CONTROL / root fatal |

A successful static capability check **never changes the meaning of the operation**. A typed `raise` cannot be caught as a `throw`, and a `panic` cannot be recovered locally. Host fatal faults, allocation failures, cancellation and runtime traps are not source-level `Panicable` values and must never be relabeled as a user-supplied error.

## Error classes

**Decided 2026-12-31 (owner):** a user error class takes a message and may have fields, `new HttpError("not found", 404)`, and a class that implements `Throwable` without extending `Error` can be thrown.

The rest of this section is **proposed**. It describes what the Cranelift and LLVM compilers do in atto-source.cranelift #1213 and atto-source.llvm #2673, and the owner has not ruled on it.

```atto
define class StatusError extends Error as
  pub val int status;
end
define class HttpError extends StatusError as
  pub val String url;
end
define class Fault implements Throwable as end

try { throw! new HttpError("not found", 404, "/a"); }
catch (HttpError e) { stdio.println(e.message + " " + e.url); }
catch (Error e) { }   // every other Error
catch (e) { }         // anything thrown, also a Fault
```

- Without a constructor of its own, a subclass of `Error` takes the message first and then each field that has no default, inherited fields first. `new Foo()` is legal when no field needs a value, and its message is empty. A class that does not extend `Error` has no message and takes only its fields.
- Catch clauses are tried in order. `catch (T e)` takes a `T` or a subclass of it. An error that no clause takes propagates unchanged.
- `catch (Error e)` passes by a class that does not extend `Error`. `catch (e)`, `catch { }` and `trap!` take everything thrown.
- The class and all fields survive a call, a task boundary, `trap!` and a rethrow.
- What a clause without a type took may lack `Raisable` or `Panicable`, so `raise!` or `panic!` of it is rejected if some class in the program lacks that interface.

Still open: a constructor or methods declared by an error class, field types other than `int`, `bool` and `String`, mutable fields, and whether `throws(T)` may name a class that does not extend `Error` (the next section still says no).

## Effect declarations and checking

`throws(T)`, `raises(T)`, and `panics(T)` name the *upper bound(s)* of the corresponding source effect, not an instruction to convert the error. Each named `T` must resolve to an `Error` subtype satisfying the matching nominal interface; `throws(int)`, `raises(string)`, `panics(object)` and `throws(UnrelatedButThrowable)` are errors. Duplicate entries and unresolvable types are errors.

At each operation the checker must:

1. Type-check the expression exactly once without runtime coercion.
2. Require the matching interface, including for variables, function results, unions, generic instantiations and inherited members. A union is eligible only if **every** possible alternative satisfies the requirement.
3. If an explicit effect clause exists, prove the actual emitted error type is assignable to one of that clause's listed types. Inference may supply missing clauses for functions where annotations are optional; inference must not override an explicit bound. Public APIs may choose a stricter explicit-effect policy independently.
4. Enforce `pure` and caller effect constraints transitively; unsupported generic/effect inference must fail closed.
5. Preserve the original error type, identity, message and source operation across the unwind and across actor/task boundaries.

Use a distinct `E_FAILURE_TRAIT` diagnostic for an operand missing `Throwable` / `Raisable` / `Panicable`; use `E_EFFECT_TYPE` for a malformed or violated declaration. Legacy subset compilers may continue to report `E_TYPE` or `E_UNSUPPORTED` **until they implement this profile**, but must not silently accept an invalid program.

## Example

```atto
fnc checked_value(bool valid): int throws(Error) {
  if !valid then
    throw new Error("invalid value");
  fi
  return 42;
}

fnc escalate(): void raises(Error) {
  raise new Error("escalated");
}

fnc fatal_error(): void panics(Error) {
  panic new Error("unrecoverable");
}
```

The following are **negative conformance cases**, not executable playground demonstrations:

```atto
throw "bad";                 // missing Throwable
raise 123;                   // missing Raisable
panic false;                 // missing Panicable
// A class implementing Throwable can be thrown, but is still not an Error:
val Error e = new Fault();   // Fault implements Throwable, does not extend Error
throws(int)                  // invalid effect declaration type
raises(Error) { throw ...; } // no implicit conversion from throw to raise
```

Future implementations should test each operation with base `Error`, an inherited `Error` subclass, a nominally conforming non-`Error`, a scalar, an unknown type, an invalid union, and a mismatched declared effect. Run positive and negative guest compile tests on the exact compiler head before claiming parity. No preview example or syntax-only test counts as a guest execution.


## Verified implementation boundaries (16 November 2026)

This contract is broader than the currently admitted browser compilation subset.

- [Rust compiler PR #179](https://github.com/atto-lang/atto-source.rs/pull/179) checks built-in `Error` throws and typed, transitive top-level effects. [Exact-tree CI](https://github.com/agent-pontifex/atto-ci/actions/runs/43795021567) passed native Rust/Wasm and Chromium with 415 conformance checks, zero failures.
- [Rust compiler PR #228](https://github.com/atto-lang/atto-source.rs/pull/228) extends independent effect bounds and transitive checking to class/static/actor methods. [Exact-tree CI](https://github.com/cliptown/atto-ci/actions/runs/43933385384) passed 422 conformance checks and 376 native-vs-Wasm compiler-byte comparisons.
- [Rust compiler PR #229](https://github.com/atto-lang/atto-source.rs/pull/229) validates actor receive annotations but **rejects every potential escaping receiver failure with `E_UNSUPPORTED`** until priority CONTROL dispatch exists. It also prevents declarations from shadowing `Error`, `Throwable`, `Raisable` or `Panicable`, preserving `E_RESERVED`. [Exact-tree CI](https://github.com/cliptown/atto-ci/actions/runs/43935199611) passed 430 conformance checks, zero failures, 384 native-vs-Wasm and real Chromium E2E.

All listed compiler PRs remain drafts and are stacked in dependency order. Passing tests on a *private SHA-identical carrier tree* establish Rust/Wasm subset test execution, not Java/LLVM/.NET parity. The carrier binary and receipt have **not** been promoted to the public `/play` artifact. Full class/interface nomination, error subtype identity/transport, actual `raise`/`panic` guest unwinding and actor-supervisor semantics remain tracked in [Rust issue #184](https://github.com/atto-lang/atto-source.rs/issues/184).


## Compatibility and admission

This contract refines the Error-only rule in [defer/recover/unwind v1](defer-recover-unwind-v1.md); since the owner ruling of 2026-12-31 it also admits a non-`Error` class that implements the matching interface. For the newer Rust source compiler's restricted profile, `throw Error("message")` is supported; the published playground compiler is independently pinned to older bytes and currently rejects this syntax. `new Error(...)` and advanced clauses in the example are illustrative until independently admitted. Do not mark this capability as shipped in the public playground without parser, checker, ABI, guest unwind and error-supervision evidence.
