# Native int actor image and its interface files v1

Status: **PROPOSED**. The formats describe what two compilers already write; see [Evidence](#evidence). The [growth rules](#growth-rules) are [decided](../decisions/2027-01-01-actor-image-growth-rules.md), and nothing enforces all of them yet.
Applies the names from [generated header profiles](../language/header-ratification-v1.md) to actors. How an upgrade behaves is in [chapter 27, section 3](../spec/27-actor-heaps-stacks-and-hot-upgrade.md); this document covers only the formats.

## Problem

A host that loads a compiled actor sees numbers and hashes. It cannot show a field's name, and it cannot know whether the actor ever replies. Someone planning an upgrade has the same problem without the source. Both compilers therefore write two text files next to the image, but the format of the image and of these files was stated only in code comments and in the documents of each repository.

## Scope

This document covers the images of int-only actors, and only these have the two files:

- the program defines one actor, which receives `ActorMail<int>`;
- every field is an `int`;
- the actor does not suspend and is not isolated.

LLVM gives other actors a v1 image too: ones with the older `on_message(int amount): int` form, whose protocol string ends in `->int`, and ones that suspend or are isolated. Those images have no interface files.

Asked for the files of any other actor, a compiler refuses by name and writes nothing. A file that left something out would read as if the actor did not have it.

Neither file is authority. Nothing in them proves which image is running, and the 64-bit IDs are not collision resistant.

## The image

An image is native code that exports these symbols for an actor `T`:

| Symbol | Contents |
| --- | --- |
| `atto_actor_T_abi_v1` | the descriptor: eight words |
| `atto_actor_T_fields_v1` | the field count, then five words for each field in heap order |
| `atto_actor_T_migrations_v1` | only if the source has an `upgrade from` or `downgrade to` block |
| `oreslang_actor_T_init(heap, domain, epoch)` | runs once per incarnation, before the first message |
| `oreslang_actor_T_on_message(heap, domain, epoch, message)` | runs one message. Returns the value passed to `self.send`, or 0 |

A word is a `u64` in the byte order of the target, aligned to 8 bytes.

**Descriptor:** the magic `ATTOACT1` (`0x3154434F4F545441`), the version 1, the field count, `state_schema_id`, `protocol_id`, the flags, `control_id` and the number of heap slots. The three IDs are [explained below](#attoabi-the-compiled-image).

**Flags:** bit 0 marks an actor that suspends, and bit 1 an isolated one. An int-only actor has neither, so its flags are 0.

**Field:** the name ID, the type (0 is `int`), 1 if it is mutable, 1 if it has an upgrade value, and that value or 0.

**Migrations:** a count and a pointer to the entries. An entry is the direction (0 upgrade, 1 downgrade), the field count of the other version, a pointer to that version's fields (two words each: name ID and type) and a function. The function gets the old and the new state, writes nothing else, and returns nonzero if its arithmetic fails. Both hosts accept at most 64 entries, with at most 16 fields each.

An image also imports functions of its host. Their list is not specified here yet.

## Common rules for both files

- The text is UTF-8 JSON with the exact line breaks and key order shown here, no other white space, and one newline at the end. Two compilers must write the same bytes for the same source.
- Every name is an ASCII identifier, so nothing needs escaping.
- An ID is the FNV-1a-64 hash of the quoted text, written as 16 lowercase hexadecimal digits.
- A reader that does not know the `profile` or `format` value refuses the file. It does not guess.

## `.attoabi`: the compiled image

For a host that loads the image. Profile `atto-actor-image-int-v1`:

```json
{"profile":"atto-actor-image-int-v1","actor":"Quiet","abi":"cdecl","flags":0,
"state_schema_id":"675f1dfa69a656eb","protocol_id":"0f4c29a431c5d7b1","control_id":"4f9280029729cf0c",
"symbols":{"descriptor":"atto_actor_Quiet_abi_v1","fields":"atto_actor_Quiet_fields_v1","migrations":null,"init":"oreslang_actor_Quiet_init","on_message":"oreslang_actor_Quiet_on_message"},
"message_type":"int64","result_type":"int64","replies":false,
"fields":[
{"name":"last","name_id":"0456d2ad905847d9","type":"int64","mutable":true,"upgrade_value":0}
],
"migrations":[]}
```

| Key | Meaning |
| --- | --- |
| `state_schema_id` | hash of `atto.actor.state.v1\|<Actor>\|`, then `<index>:<field>:int:<mut or let>\|` for each field |
| `protocol_id` | hash of `atto.actor.protocol.v1\|<Actor>\|on_message(int)->void` |
| `control_id` | hash of `atto.actor.control.v1\|parent=runtime-root\|child=<Actor>\|emits=ready,stopped,panic\|accepts=init,stop\|restart=new-incarnation` |
| `symbols` | the exported names. `migrations` is `null` if the actor has no migration block |
| `replies` | whether the source contains `self.send`. If it is `false`, the handler's result is a filler 0 and not a reply |
| `fields` | the state in heap order. Field `i` is at byte `8 * i`. `name_id` is the hash of the name |
| `upgrade_value` | what a derived upgrade gives this field when it is new. `null` if there is no such value, because `on_start` or a computed initializer sets it |
| `migrations` | one `{"direction":"upgrade","fields":["total","count"]}` per block, or `"downgrade"`, in the order the code reads them, one per line |

A host checks every value it can against the loaded image and refuses the file if one differs. It cannot check `replies`, because the image does not record it unless it has the [traits table](#first-use-replies).

`protocol_id` does not depend on `replies`. A new version that stops replying is therefore still compatible by ID, and a host has to compare `replies` itself.

## `.attoi`: the actor

For a sender, or for someone planning an upgrade. Format `atto-actor-interface-int-v1`:

```json
{"format":"atto-actor-interface-int-v1","actor":"Ledger","receives":["int"],"replies":["int"],"may_panic":true,
"state":[
{"name":"seen","type":"int","mutable":true,"upgrade_value":-7},
{"name":"step","type":"int","mutable":false,"upgrade_value":10},
{"name":"total","type":"int","mutable":true,"upgrade_value":null}
],
"upgrades_from":[["amount"],["count","total"]],"downgrades_to":[["count","total"]],
"not_covered":["package_identity","message_names","supervision"],
"messages_sha256":"9144378d85a141e6c37a2ac38d0fc400d922855f64580684afac6bee94b058bc",
"state_sha256":"137870ff95bc2ec842f5c0cc9437428a34c538bbefeaf5e6d57d7d5582f88401"}
```

- Order that no reader may rely on is sorted away: `state` by name, each header by name, then the headers.
- `replies` is `[]` for an actor that never sends.
- `messages_sha256` is the SHA-256 of `atto-actor-interface-int-v1:messages`, a zero byte, and the first line with its newline. `state_sha256` uses `:state` and the lines from `"state"` to `"downgrades_to"`. A change inside a handler moves neither.
- `not_covered` lists what the file does not say.

Only the suffix `.attoi` is decided. What such a file contains, and whether it is text, is still open ([module interfaces](native-module-interfaces-v1.md)). This section records what the compilers write today and does not decide that.

## Other formats

A file that describes the functions of a library unit also ends in `.attoabi`. Its `profile`, `atto-header-module-scalar-v1`, tells the two apart.

The suffix says nothing about the version. A reader checks `profile` first and refuses a value it does not know, including a later version of one that it does.

The polyglot host describes a running actor as JSON with `"format":"atto-actor-host-v1"`. That is [not an `.attoabi` file](../decisions/2027-01-01-actor-image-growth-rules.md#the-name-attoabi).

## Growth rules

Decided 2027-01-01. They hold for every addition after version 1.

1. The descriptor stays at eight words and a field at five. A host may rely on that for version 1.
2. Anything new gets its own exported table, named like the others. Its first word is its size in bytes, so it can grow too. A host that does not know the table ignores it.
3. If ignoring an addition would change what the actor does, the image also sets a new flag bit. A host refuses an image with a flag it does not know. Both existing hosts already do this.
4. A new flag reaches hosts first and compilers second. Otherwise images stop loading.
5. The interface files are compared whole, so a new key needs a new `profile` or `format` value.

No length field is needed in the descriptor: rule 1 fixes its size, and every later table carries its own.

### First use: `replies`

The image does not record `replies`, so a host cannot check that value of the `.attoabi` file. A table `atto_actor_T_traits_v1` adds it with two words: its size (16), and 1 if the source contains `self.send`, otherwise 0. A host that knows the table checks the file against it, and needs no file to know whether the actor replies. Older hosts are unaffected, and neither the file nor the image version changes. An image without the table makes no claim. Only images of int-only actors have it, because the older `on_message` form returns a value without `self.send`.

### Not proposed: message names

An actor that receives `ActorMail<int>` has no message name in its source, so a compiler has nothing to write. Names belong to actors that receive an enum, which do not have an image of this profile.

## Evidence

- Writers: atto-source.llvm [#2742](https://github.com/atto-lang/atto-source.llvm/pull/2742) (merge `1b13c5fe`) and atto-source.cranelift [#1257](https://github.com/atto-lang/atto-source.cranelift/pull/1257) (merge `e8b24bad`). Both test against the same reviewed files, from which the two examples above are copied.
- Reader: atto-polyglot-actors [#9](https://github.com/atto-lang/atto-polyglot-actors/pull/9) (merge `7c4e0e1d`).
- Cross-compiler runs on Linux x86-64, with actors of each compiler upgraded to code of the other: [LLVM workflow](https://github.com/atto-lang-test/atto-source.llvm-ci/actions/runs/53074344274), [Cranelift workflow](https://github.com/atto-lang-test/atto-source.cranelift-ci/actions/runs/53074345150).
