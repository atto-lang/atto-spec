# Owned string extraction through borrowed fields

Language decision for all backends. Qualification is per compiler and per case.

A string field of a borrowed receiver may be observed without copying.
Returning it as an owned string or initializing an owned local from it requires
explicit extraction. This applies to implicit self loans, explicit read and
exclusive loans, and nested field paths. A mutable loan grants no authority
to leave the original object partially moved. A cast, temporary binding,
conditional or synthetic getter must not bypass the rule.

| Expression through borrowed self | Required behavior |
| --- | --- |
| `return self.age;` for int | Allow ordinary scalar value copy |
| `return self.name;` for owned String | Reject with a borrowed-field diagnostic and suggest `copy! self.name` |
| `return copy! self.name;` | Return an independently live immutable string when permitted by field policy |
| `return copy!! self.name;` | Require the separate deep-copy capability |
| `return borrow! self.name;` | Require a borrowed result and proven lifetime tied to the receiver |
| `return take! self.name;` or `move!` | Reject transfer through a loan |
| `return share! self.name;` | Reject conversion through a loan |

A string can support explicit copying without supporting implicit extraction.
Evaluate the operand once. Reusing immutable storage requires a lifetime,
isolation and reclamation proof. No allocation count or byte duplication is
promised. NoCopy and actor confinement remain in force.

Under the [sharing contract](shared-ownership-and-guards-v1.md), converting
an eligible owner with `share!` yields a distinct Shared<T> and invalidates
exclusive access. A compiler without typed sharing must diagnose unsupported
sharing before emission, including for scalar operands. Erasing the handle
to plain T at type checking is invalid. Legacy aliases follow the same rule.

See [ownership vocabulary](ownership-vocabulary-v1.md) and the
[copy contract](copyable-ownership-v1.md).

## Copy capabilities

Check three distinct questions at the use site after substituting generic
parameters and resolving the projected field type. These are semantic
capabilities. No new surface annotations are required by this rule.

| Capability | Question | String field through a loan |
| --- | --- | --- |
| ImplicitCopy | May an owned destination take a value without an explicit operation? | No |
| Copyable | Can an explicit shallow snapshot preserve ownership and alias invariants? | Yes, subject to field policy |
| DeepCopyable | Is an independent copy of all mutable reachable state proven? | Yes for immutable built-in text |

The scalar representation of text does not grant ImplicitCopy. A string
literal or newly constructed string is already a value. Returning an
existing owned binding remains subject to the normal transfer rules.
The three checks do not substitute for one another. In particular a deep
copy witness cannot justify a shallow copy of a mutable graph.

Preserve the selected operation, resolved place, loan origin and copy
witness through ownership verification. Only after verification may a
backend reuse immutable storage. The optimizer must preserve evaluation
count, destruction order guarantees, actor isolation and allocator lifetime.
A shared handle may not be erased into an owned string to satisfy a return.
