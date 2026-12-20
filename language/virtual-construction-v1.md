# Virtual construction methods

Owner direction, 2026-12-20. The two type-qualified calls below are compiler-recognized virtual methods. Backend coverage is tracked separately.

| Resolved owner | Virtual call | Equivalent construction | Result |
| --- | --- | --- | --- |
| Identity class C | `C::new(args)` | `new C(args)` | Fresh logical identity of C |
| Struct S | `S::make(args)` | `make S(args)` | Initialized value of S |

Here virtual means the compiler supplies the entry for the resolved nominal type. No instance exists on entry. Neither call performs static function lookup, requires a vtable slot, nor dispatches through a partially initialized receiver. The programmer supplies initialization logic via existing constructor declarations. No static declaration, extension or inherited factory can replace this entry. This supersedes the static-factory interpretation of these operations in [#293](https://github.com/atto-lang/atto-spec/issues/293). Use separately named functions for custom factories. Legacy dot syntax and contextual factory migration remain separate decisions.

## Resolution and lowering

1. Recognize a type followed by the single token `::`, the corresponding name and a parenthesized argument list. Preserve other uses of `::`, including context binding. Resolve the owner and generic arguments by nominal identity. Reject a wrong owner kind, unknown type, or inaccessible construction. Actor creation stays on the actor creation path.
2. Select exactly the constructor permitted by the equivalent existing form, including visibility, overloads, ownership and effects. Empty parentheses request a valid zero-argument construction. They grant no implicit defaults, field writes or aggregate bypass. Preserve [struct overload and delegation checks](struct-construction-v2.md) and [class arity rules](../spec/27-aot-overloads-nested-and-binary-patterns.md).
3. Lower to the same checked construction operation as the equivalent form. Evaluate arguments once in source order. For a class, obtain storage under the active allocation policy, bootstrap the instance and run its initializer chain once. For a struct, initialize the value in a legal destination, including registers or inline storage where possible. The spelling imposes no heap allocation on structs.
4. Publish the result only after required fields are initialized and final fields assigned exactly once. On failure, unwind initialized resources and release any reserved storage under the existing ownership rules. Propagate the original failure. No partially initialized result may escape.

## Conformance

For each supported profile compare checked IR or emitted code and execute both spellings. Include zero and nonzero arities where available, wrong kind, unresolved owner, invalid arity, incomplete initialization and invalid argument types. Check fresh identity across repeated class construction, value independence across struct construction, and cleanup on failed initialization where the runtime supports those observations. Unsupported profiles must report coverage separately.
