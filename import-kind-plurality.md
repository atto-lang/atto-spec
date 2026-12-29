# Typed import kinds and plurality

Accept singular and plural kind keywords in import selector context only. Both spellings normalize to the same semantic kind, independent of selector count. Support module/modules, namespace/namespaces, class/classes, struct/structs, trait/traits, impl/impls, interface/interfaces, actor/actors, enum/enums, type/types, fnc/fncs, const/consts. No change to declaration keywords. Additional kinds require canonical declaration identity and export semantics.

Examples:
```atto
import actor worker from pkg org.foo.bar;
import (interface parser), (trait f, a, z), (impl f), (actor x) from pkg org.foo.bar;
import (interfaces parser), (traits f, a, z) from pkg org.foo.bar;
```

The mixed example has two default bindings named f. It must parse as valid grammar but must be rejected for duplicate binding unless an explicit alias disambiguates, e.g. `(impl f as f_impl)`. Do not relax collisions or kind checking. An impl import selects an explicitly named, exported implementation identity; do not infer arbitrary anonymous implementations, activate implementations implicitly, or bypass coherence/visibility rules. Resolve canonical impl naming and activation semantics before enabling executable linking.

All source domains and grouping forms share this normalization. atto-format.rs may standardize spelling; recommended default singular for one selector, plural for multiple selectors of the same kind, with round-trip AST equivalence and idempotence. The compiler accepts either regardless of formatting. Add positive and negative conformance for all kinds, aliases, duplicates, kind mismatches, private exports and impl coherence. No claim of implementation or backend qualification.
