import AttoActors.Rules
import AttoActors.Independence
/-!
# Three small actors

The same programs exist as `.atto` files in `atto-platform-conformance`
(`fixtures/actor-turns`). Each is proved safe for every schedule, or shown
broken by one exact schedule.
-/
namespace AttoActors.Examples

/-! ## Producer: a failed turn must not send

Sends its counter, adds one, and may then fail. -/

inductive PF where
  | begin (fails : Bool) | sent (fails : Bool) (n : Nat) | wrote (fails : Bool) | skip
  deriving DecidableEq

def producer : Code Nat PF Nat where
  start m := .begin (m == 1)
  step
    | .begin b, n => .send 1 n (fun ok => if ok then .sent b n else .skip)
    | .sent b n, _ => .write (n + 1) (.wrote b)
    | .wrote b, _ => if b then .panic else .done
    | .skip, _ => .done

def producerProgram (pub : Publish) : Program Nat PF Nat :=
  { code := fun _ => producer, limit := fun _ => 1, publish := pub }

/-- On every schedule, with any failures and any refused sends, the producer
has published exactly 0, 1, 2, … up to its committed counter, once each. -/
theorem producer_sends_each_once {c₀ c : Config Nat PF Nat} {a : Actor} (mail : List Nat)
    (h₀ : c₀ a = fresh 0 mail) (h : Reachable (producerProgram .atCommit) c₀ c) :
    (c a).sent = (List.range (c a).committed).map (fun n => (1, n)) := by
  refine concurrent_rule (I := fun s sent => sent = (List.range s).map (fun n => (1, n)))
    (J := fun f s st sent => match f with
      | .begin _ | .skip => st = [] ∧ sent = (List.range s).map (fun n => (1, n))
      | .sent _ n => s = n ∧ st = [(1, n)] ∧ sent = (List.range n).map (fun n => (1, n))
      | .wrote _ => ∃ n, s = n + 1 ∧ st = [(1, n)] ∧ sent = (List.range n).map (fun n => (1, n)))
    rfl ?_ 0 mail h₀ rfl h
  constructor
  · intro m s sent hi; exact ⟨rfl, hi⟩
  · intro f s st sent s' k hj hs
    cases f with
    | wrote b => cases b <;> simp [producerProgram, producer] at hs
    | sent b n =>
      simp [producerProgram, producer] at hs
      obtain ⟨rfl, rfl⟩ := hs
      exact ⟨n, rfl, hj.2⟩
    | _ => simp [producerProgram, producer] at hs
  · intro f s st sent b m k hj hs
    cases f with
    | wrote b => cases b <;> simp [producerProgram, producer] at hs
    | begin b =>
      simp [producerProgram, producer] at hs
      obtain ⟨rfl, rfl, rfl⟩ := hs
      exact ⟨⟨rfl, by simp [hj.1], hj.2⟩, hj⟩
    | _ => simp [producerProgram, producer] at hs
  · intro f s st sent k hj hs
    cases f with
    | wrote b => cases b <;> simp [producerProgram, producer] at hs
    | _ => simp [producerProgram, producer] at hs
  · intro f s st sent hj hs
    cases f with
    | wrote b =>
      obtain ⟨n, rfl, rfl, rfl⟩ := hj
      simp [List.range_succ]
    | skip => simpa [hj.1] using hj.2
    | _ => simp [producerProgram, producer] at hs

/-- The guest program: the counter starts at 5, and the first of two turns fails. -/
def twoTurns : Config Nat PF Nat := fun a => fresh 5 (if a = 0 then [1, 0] else [])

def turn (a : Actor) (steps : Nat) : List Label := .start a :: List.replicate steps (.run a true)

/-- Control: with immediate publication the same program sends 5 twice, because
the failed turn's counter went back but its message had left. -/
theorem control_failed_turn_sends_twice :
    (exec (producerProgram .immediate) twoTurns (turn 0 3 ++ turn 0 3)).map
      (fun c => (c 1).inbox) = some [5, 5] := by decide

theorem failed_turn_sends_once :
    (exec (producerProgram .atCommit) twoTurns (turn 0 3 ++ turn 0 3)).map
      (fun c => (c 1).inbox) = some [5] := by decide

/-! ## Till: a read that goes stale across an await

Reads the balance, awaits, then pays from what it read. -/

structure TillState where
  balance : Nat
  paid : Nat
  deriving DecidableEq

inductive TF where
  | read | pay (seen : Nat) | stop
  deriving DecidableEq

def staleTill : Code TillState TF Unit where
  start _ := .read
  step
    | .read, s => .await (.pay s.balance)
    | .pay seen, s => if seen > 0 then .write ⟨seen - 1, s.paid + 1⟩ .stop else .done
    | .stop, _ => .done

/-- The fix: look at the balance again after the await. -/
def freshTill : Code TillState TF Unit where
  start _ := .read
  step
    | .read, s => .await (.pay s.balance)
    | .pay _, s => if s.balance > 0 then .write ⟨s.balance - 1, s.paid + 1⟩ .stop else .done
    | .stop, _ => .done

def tillProgram (code : Code TillState TF Unit) (limit : Nat) : Program TillState TF Unit :=
  { code := fun _ => code, limit := fun _ => limit, publish := .atCommit }

def Conserved (s : TillState) (_ : List (Actor × Unit)) : Prop := s.balance + s.paid = 1

/-- As a serial actor the stale read is harmless: nothing ran in between. -/
theorem serial_till_safe {c₀ c : Config TillState TF Unit} {a : Actor} (mail : List Unit)
    (h₀ : c₀ a = fresh ⟨1, 0⟩ mail) (h : Reachable (tillProgram staleTill 1) c₀ c) :
    (c a).committed.balance + (c a).committed.paid = 1 := by
  refine serial_rule (I := Conserved)
    (J := fun f s _ _ => s.balance + s.paid = 1 ∧ ∀ n, f = .pay n → n = s.balance)
    rfl rfl ?_ ⟨1, 0⟩ mail h₀ rfl h
  constructor
  · intro m s sent hi; exact ⟨hi, by simp [tillProgram, staleTill]⟩
  · intro f s st sent s' k hj hs
    cases f <;> simp only [tillProgram, staleTill, reduceCtorEq] at hs
    split at hs <;> simp at hs
    obtain ⟨rfl, rfl⟩ := hs
    have := hj.2 _ rfl
    exact ⟨by simp only; omega, by simp⟩
  · intro f s st sent b m k hj hs
    cases f <;> simp [tillProgram, staleTill] at hs
    split at hs <;> contradiction
  · intro f s st sent k hj hs
    cases f <;> simp [tillProgram, staleTill] at hs
    · subst hs; exact ⟨hj.1, hj.1, by simp⟩
    · split at hs <;> contradiction
  · intro f s st sent hj _; exact hj.1

/-- The fixed version is safe with any number of overlapping receives. -/
theorem concurrent_till_safe {c₀ c : Config TillState TF Unit} {a : Actor} (limit : Nat)
    (mail : List Unit) (h₀ : c₀ a = fresh ⟨1, 0⟩ mail)
    (h : Reachable (tillProgram freshTill limit) c₀ c) :
    (c a).committed.balance + (c a).committed.paid = 1 := by
  refine concurrent_rule (I := Conserved) (J := fun _ s _ _ => s.balance + s.paid = 1)
    rfl ?_ ⟨1, 0⟩ mail h₀ rfl h
  constructor
  · intro m s sent hi; exact hi
  · intro f s st sent s' k hj hs
    cases f <;> simp only [tillProgram, freshTill, reduceCtorEq] at hs
    split at hs <;> simp at hs
    obtain ⟨rfl, rfl⟩ := hs
    simp only; omega
  · intro f s st sent b m k hj hs
    cases f <;> simp [tillProgram, freshTill] at hs
    split at hs <;> contradiction
  · intro f s st sent k hj _; exact ⟨hj, fun _ _ hi => hi⟩
  · intro f s st sent hj _; exact hj

def twoCustomers (a : Actor) : ActorState TillState TF Unit :=
  fresh ⟨1, 0⟩ (if a = 0 then [(), ()] else [])

/-- Control: the stale version as an ordinary actor pays twice from one coin.
No data race is involved: every step ran alone. -/
theorem control_overlap_pays_twice :
    (exec (tillProgram staleTill 2) twoCustomers
      [.start 0, .run 0 true, .start 0, .run 0 true,
       .resume 0 0, .run 0 true, .run 0 true, .resume 0 1, .run 0 true, .run 0 true]).map
      (fun c => (c 0).committed) = some ⟨0, 2⟩ := by decide

/-! ## Bank: serial, and still broken by an await

Takes 10 from `a`, awaits, then may fail before adding it to `b`. -/

structure BankState where
  a : Nat
  b : Nat
  deriving DecidableEq

inductive BF where
  | take | wait | give | stop | crash
  deriving DecidableEq

def splitTransfer : Code BankState BF Bool where
  start fails := if fails then .take else .stop
  step
    | .take, s => .write ⟨s.a - 10, s.b⟩ .wait
    | .wait, _ => .await .crash
    | .give, s => .write ⟨s.a, s.b + 10⟩ .stop
    | .stop, _ => .done
    | .crash, _ => .panic

def bankProgram : Program BankState BF Bool :=
  { code := fun _ => splitTransfer, limit := fun _ => 1, publish := .atCommit }

/-- Control: one receive at a time, and the 10 is gone. The await committed the
first half; the failure could not undo it. -/
theorem control_serial_await_loses_money :
    (exec bankProgram (fun _ => fresh ⟨10, 0⟩ [true])
      [.start 0, .run 0 true, .run 0 true, .resume 0 0, .run 0 true]).map
      (fun c => (c 0).committed) = some ⟨0, 0⟩ := by decide

/-! ## Independence is not just "different actors" -/

def twoProducers (target : Actor → Actor) : Program Nat PF Actor :=
  { code := fun a =>
      { start := fun _ => .begin false
        step := fun f _ => match f with
          | .begin _ => .send (target a) a (fun _ => .skip)
          | _ => .done }
    limit := fun _ => 1, publish := .atCommit }

def bothReady : Config Nat PF Actor :=
  fun a => { fresh 0 [] with running := if a < 2 then some .skip else none,
                             staged := if a < 2 then [(if a = 0 then 2 else 3, a)] else [] }

def bothReadySameTarget : Config Nat PF Actor :=
  fun a => { fresh 0 [] with running := if a < 2 then some .skip else none,
                             staged := if a < 2 then [(2, a)] else [] }

theorem different_targets_independent :
    independent (twoProducers id) bothReady (.run 0 true) (.run 1 true) = true := by decide

/-- Control: two different actors, one target. The check refuses, and it must:
the two orders leave different mailboxes. -/
theorem control_shared_target :
    independent (twoProducers id) bothReadySameTarget (.run 0 true) (.run 1 true) = false ∧
    (exec (twoProducers id) bothReadySameTarget [.run 0 true, .run 1 true]).map
      (fun c => (c 2).inbox) = some [0, 1] ∧
    (exec (twoProducers id) bothReadySameTarget [.run 1 true, .run 0 true]).map
      (fun c => (c 2).inbox) = some [1, 0] := by decide

/-- Control: publishing to an idle actor enables its next receive. -/
theorem control_send_enables_start :
    independent (twoProducers id) bothReady (.run 0 true) (.start 2) = false ∧
    (step (twoProducers id) bothReady (.start 2)).isSome = false ∧
    ((step (twoProducers id) bothReady (.run 0 true)).bind
      (fun c => step (twoProducers id) c (.start 2))).isSome = true := by decide

end AttoActors.Examples
