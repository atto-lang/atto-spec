# What an `.attoi` file contains v1

Status: **ACCEPTED** 2027-01-01, see [the decision](../decisions/2027-01-01-attoi-contents.md). Every `.attoi` file that existed then already followed these rules, so accepting them changed no file and no compiler.

## Problem

Compilers write two kinds of `.attoi` file, one for a library unit and one for an actor. No document said what they have in common, whether the format is text, or what may be added. Only tests read these files at the time, so the rules could be settled without breaking a reader.

## Rules

1. An `.attoi` file says what a declaration **means** to Atto code that uses it. What a compiler made of it belongs in `.attoabi`.
2. It is JSON text that follows the [common rules](#common-rules).
3. The two formats in use are accepted as they are: `atto-semantic-interface-scalar-v1` and `atto-actor-interface-int-v1`.
4. A new kind of content gets a new `format` value. An existing format never changes.
5. The file is a description. It is not proof of what is running, and no compiler imports it yet.

## What belongs in which file

| Fact | `.attoi` | `.attoabi` |
| --- | --- | --- |
| Names and Atto types, such as `int` | yes | names only |
| Defaults, ownership, thrown errors, whether a call suspends or can panic | yes | only what a C caller must know |
| What an actor receives and replies, and which versions it can be upgraded from | yes | yes, as the image encodes it |
| C symbols, calling convention, machine types such as `int64` | no | yes |
| Field positions, hashes of names, the image's 64-bit IDs | no | yes |

Neither file contains function bodies, private functions, values from a running program, file paths, dates, compiler versions or a hash of the source.

## Common rules

1. The text is UTF-8 JSON that ends in one newline. Each format fixes the key order and the line breaks. Compilers that write the same format write the same bytes for the same source.
2. The first key is `format`. A reader that does not know its value refuses the file.
3. The file names its subject: `unit` for a library unit, `actor` for an actor.
4. Lists whose order means nothing are sorted. Parameters keep their order.
5. An empty list, `false` or `null` is a fact that the compiler checked. If the source has something the format cannot express, the compiler names it and writes no file.
6. `not_covered` lists what the format never says, so nobody reads silence as "no".
7. The last keys are fingerprints, each named `<part>_sha256`. Each is a SHA-256 over a name for its format and part, a zero byte, and the exact bytes of that part. Equal fingerprints mean an equal description, not equal behaviour or a trusted author.
8. A change to a function body, a comment or the order of declarations changes nothing in the file.

## The two formats

| | Library unit | Actor |
| --- | --- | --- |
| `format` | `atto-semantic-interface-scalar-v1` | `atto-actor-interface-int-v1` |
| Covers | public functions that take and return `int` or `bool` | an actor that receives `ActorMail<int>` and has only `int` fields |
| Says | parameters, result, and for each function its generics, ownership, defaults, errors and effects | messages, replies, state fields, upgrade and downgrade versions |
| Fingerprints | `api_sha256`: everything above it | `messages_sha256` for senders, `state_sha256` for upgrades |
| Written by | atto-source.rs | atto-source.llvm and atto-source.cranelift, byte for byte the same |
| Full description | [atto-source.rs](https://github.com/atto-lang/atto-source.rs/blob/main/docs/generated-header-scalar-v1.md) | [actor image](actor-image-interface-v1.md#attoi-the-actor) |

Parameter names are part of a library unit's interface, because a call can name its arguments. Renaming a parameter therefore changes `api_sha256`.

One library function, shortened from `stdlib/core/ascii.attoi`:

```json
{"name":"is_digit","generics":[],"params":[{"name":"c","type":"int","ownership":"copy","default":null}],"result":"bool","throws":[],"suspends":false,"may_trap":true}
```

## Adding to it

- The decided [growth rule 5](../decisions/2027-01-01-actor-image-growth-rules.md) covers the actor files: a new key needs a new `format` value. The same now holds for every `.attoi` file.
- A compiler keeps writing the oldest format that can describe the source. Files that need nothing new keep their bytes.
- A reader lists the formats it knows, and may know several.
- The two formats use different words for the same fact: `may_trap` and `may_panic`. Later formats use `may_panic`.

These have no format yet, and a compiler refuses them today: errors, suspension, generics, default values, classes, ownership other than `copy`, and actors that receive an enum or have fields other than `int`. Each needs its own proposal. This one does not design them.

## Two points the owner decided

**1. An actor's file lists its state.** Someone planning an upgrade needs the field names and the versions the actor accepts. The file therefore shows the names and starting values of private fields, but no values from a running actor. Atto code still cannot read the fields, and a sender needs only `messages_sha256`. The alternative was to leave the state to `.attoabi`, which also has it. That needed a new actor format and a change in both compilers.

**2. No compiler imports `.attoi` yet.** Source stays the only input. Importing needs the package identity and a way to trust the file, and both are listed as not covered.

## Alternatives

- **A binary format.** It would be smaller, but these files are reviewed as diffs beside the source.
- **One format for everything.** Units and actors share few keys, so most would be empty in any one file.
- **Merging it into `.attoabi`.** A change that only matters to C callers would then look like a change for Atto callers.

## Evidence

Checked on 2027-01-01 against all 15 committed files: 11 library units in atto-common-source (`18d47fec`) and the two test actors in each of atto-source.llvm (`e8bec1fe2`) and atto-source.cranelift (`345f5049`).

- All of them follow rules 2, 3, 6 and 7, and every fingerprint was computed again and matches. The sorting in rule 4 holds for functions and state fields.
- The LLVM and Cranelift files for the same actor are identical.
- None contains a C symbol, a machine type or a path.
- Rules 5 and 8 are covered by the tests of the three compilers. They were not run again for this proposal.
