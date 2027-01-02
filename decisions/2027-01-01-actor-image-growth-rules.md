# Decision 2027-01-01 — How the native actor image may grow

**Status:** Normative from 2027-01-01. Resolves S-81.

The language owner was asked twice on 2027-01-01, in two agent sessions, and gave short
answers to questions that covered more than this one point:

- "Do you accept the proposed growth rules for the actor image?", with a recommendation to
  accept and a description of the work that would follow. The whole answer was "ok figure it
  out, coordinate with other agents".
- "Should the CI session draft the change that moves the narrow Java checks to nightly runs,
  and do you accept the growth rules in spec 1322?" The whole answer, as the other session
  reported it, was "ok".

The agents read both answers as acceptance. The owner can correct that reading or change the
rules.

## Rules

They cover the image of an int-only actor and its
[interface files](../proposals/actor-image-interface-v1.md).

1. The descriptor stays at eight words and a field at five.
2. Anything new gets its own exported table. Its first word is its size in bytes. A host
   that does not know the table ignores it.
3. If ignoring an addition would change what the actor does, the image also sets a new flag
   bit, and a host refuses an image with a flag it does not know.
4. A new flag reaches hosts first and compilers second.
5. A new key in an interface file needs a new `profile` or `format` value.

## Why

Hosts read a fixed number of words and compare the interface files whole. Any change to
either would otherwise need a second version, and every host would have to support both.

## The name `.attoabi`

`.attoabi` names files that a compiler writes. The JSON in which the polyglot host describes
a running actor is not one of them. Its format is `atto-actor-host-v1`.

The owner was asked "Rename it, so the name only means the compilers' files?", with a
recommendation to do so. This was the second of two questions in one message, after the one
about the growth rules. The whole answer to both was "ok figure it out, coordinate with other
agents", which the agent read as a yes. Later that day the owner was asked about the rename
alone: "Want me to rename the polyglot host's own .attoabi format in atto-polyglot-actors and
open a draft PR?" The answer was "sure". Implemented in atto-polyglot-actors
[#13](https://github.com/atto-lang/atto-polyglot-actors/pull/13).

## `.attoi`

What an `.attoi` file contains was decided later the same day: see [the decision](2027-01-01-attoi-contents.md).
