# Decision 2026-12-31 — Method receivers and field writes

**Status:** Normative from 2026-12-31. Language-owner decision (alex). Rules 1 to 4
are the owner's rulings; the owner approved the consequences in rules 5 to 7 the
same day, including the rule for overrides in rule 6, which follows from chapter 27.

## Owner rulings

1. **`self` is the object's identity.** Every instance method receives it
   implicitly. A method needs no `mut self` to change the object. The reason to
   write a receiver is to give it a name other than `self`.
2. **Receiver forms.** A written receiver has its own parentheses before the
   arguments:

   ```atto
   name_of_mtd(int foo) -> void { }             // preferred: implicit self
   name_of_mtd(mut self)(int foo) -> void { }   // the same receiver, written out
   name_of_mtd(mut this)(int foo) -> void { }   // the receiver is named this
   ```

   `name_of_mtd(mut self, int foo)` stays supported but is not preferred. A method
   names its receiver at most once.
3. **Actor state changes through `handle_state`.** The mutable part of an actor
   is `self.state`, reached with `self.handle_state(critical-read |s| -> ...)`
   and `self.handle_state(critical-write |s| -> ...)`.
4. **Serial actors use `handle_state` too.** (Amended by the owner, 2026-12-31;
   this replaces an earlier version of this rule that let a serial actor use its
   plain fields directly.) An actor declared `serial` reaches all of its state,
   plain fields included, through `handle_state`. Because it handles one message
   at a time on one carrier, its guard is a different and lighter kind than the
   reader/writer lock of an ordinary actor. See
   [chapter 05](../spec/05-actors-and-state.md#state-confinement).

## Consequences

5. **Class methods write their own fields directly.** `handle_state` exists
   because an ordinary actor can have several messages in flight. A class object
   has one owner, and the borrow checker already excludes conflicting access, so
   a class needs neither `state { }` nor `handle_state`. The field declaration
   decides what a method may do:

   | Field | `set self.f <- v` in a method | Change the object that `f` refers to |
   | --- | --- | --- |
   | `let T f` | Yes | No |
   | `let mut T f` | Yes | Yes |
   | `val T f`, or `T f` with no keyword | No | No |
   | `val mut T f` | No | Yes |
   | `final T f` | No, only its one initialization | No |
   | `const T f` | No | No |

   A class that opts into a guarded `state { }` block keeps the rules of that
   block.
6. **The default gives the caller no extra access.** The compiler works out from
   the body whether a method changes the object and records that in the resolved
   signature, including writes through nested objects and other methods. Calling
   a method that changes the object needs a writable object. Calling one that
   does not works through a read-only borrow. A receiver written `(self)`
   without `mut` promises that the method changes nothing, and the compiler
   checks the promise. An interface method has no body, so chapter 27 still
   applies: `mut self` marks a method that may change the object.
   A call through a base class can run an override. A base method with no written
   receiver therefore counts as changing the object when an override in the
   program does. A base method written `(self)` is a read-only slot in the sense
   of chapter 27, so an override that changes the object is an error.
7. **Overloading ignores the receiver.** Its form, name and `mut` are not part of
   the method's arity or overload key. Declaring `x(int n)` together with
   `x(mut self, int n)`, `x(mut self)(int n)` or `x(mut this)(int n)` in one
   class is a duplicate. `x()` and `x(int n)` are different overloads.
   Constructors overload by argument count as chapter 27 says and take no
   receiver: `constructor (Foo)(int n)` already uses the first parentheses to
   name the owner.

## Must be rejected

- `set self <- other` in a method.
- A write to a `val`, unmarked, `final` or `const` field in a method.
- Direct access to the state of any actor, `serial` ones included, whether the
  field is plain or in `state { }`.
- A call through a read-only borrow to a method that changes the object.
- A write in a method whose receiver is written `(self)`.
- An override that changes the object, where the base method is written `(self)`.
- Two methods that differ only in how the receiver is written.
- A receiver written twice in one method, as in `change(mut self)(mut self): int`
  or `change(mut this)(mut self): int`.
- A receiver on a constructor.

## What this changes

- `language/callable-body-styles-v1.md` and
  `language/out-of-line-receivers-constructors-and-state-v1.md` required
  `mut self` on every method that writes. It becomes optional.
- The grammar had no receiver on methods declared inside a class.

Existing `mut self` declarations stay valid. The conformance fixture
`class-fields/fail/readonly_receiver_write.atto` still rejects, but because its
unmarked field is `val`, not because the receiver is read-only. Its expected
error needs an update.

## Backend status

As of 2026-12-31, all four backends have merged the method rules:

- Cranelift: atto-source.cranelift #1221 on `main`, and #1225 on
  `land/cranelift-demos-20261231`, the branch that LLVM's frontend is copied from.
- LLVM: atto-source.llvm #2691, on `land/llvm-demos-20261231` and not yet on `main`.
- .NET: atto-source.net #1357, on `land/net-demos-20261231` and not yet on `main`.
- Java: merged in atto-source.java #4101 (renamed receivers), #4104 (writes
  through a nested object or another method), #4109 (overrides of a `(self)`
  method), #4110 (`mut self` in interface methods, which implementations must
  match) and #4116 (writes in overrides that the caller's file does not import).
  One gap remains: the interfaces of an imported base class are checked only when
  the file imports them too.

Java first implemented the earlier version of rule 4 in #4095. #4111, merged,
refuses direct access in every actor, and #4148 brings its static Native Image
pilot and durable counter in line. LLVM #2717 and #2733, Rust #2471, and .NET
#1360 (mailbox actors) and #1379 (durable counter and typed startup) make the
same change. All are merged.

Java, LLVM and Cranelift still allow only one constructor per class.

## Conformance

Obligations are in `conformance/method-receivers-and-field-writes-v1.json`. All
are `NOT_EXECUTED`. Seven rejected programs are in `conformance/negative/` (`field-write-val`,
`receiver-*`). They are not in its `manifest.json` yet, because each listed case
needs recorded results from four backends. The diagnostic codes in them are
proposed.
