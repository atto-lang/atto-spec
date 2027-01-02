/-!
# Restart budgets, alone and nested

Chapter 18 gives every supervisor a budget: at most `B` restarts in a window of
`W`. This file proves what that promises, for any number of failures and any
depth of nesting.

* `window_bound`: no window of length `W` ever contains more than `B` restarts.
* `gives_up_iff`: a steady crash loop is stopped exactly when `B` of its
  rounds fit inside one window.
* `stopped_iff`: with `k` more supervisors above, each using the same numbers,
  the loop must be `(B + 1) ^ k` times as fast to be stopped at the top.
* `growing_windows`: if each window is `B + 1` times the one below it, a loop
  that the lowest supervisor stops is stopped at every level.
* `growing_windows_mixed`: the same with different limits, as long as no
  supervisor allows more restarts than the ones below it.

A budget counts the charge at `t` while `now < t + W`, so a charge that is
exactly `W` old no longer counts.
-/
namespace AttoActors.Supervision

/-! ## One budget -/

/-- One failure at time `now`: the new charges, or `none` if the supervisor gives up. -/
def charge (B W : Nat) (charges : List Nat) (now : Nat) : Option (List Nat) :=
  let live := charges.filter (fun t => now < t + W)
  if live.length < B then some (now :: live) else none

/-- Charges after a list of failures, newest first. -/
def charges (B W : Nat) : List Nat → Option (List Nat)
  | [] => some []
  | now :: before => (charges B W before).bind (charge B W · now)

/-- Newest first, and the clock never goes back. -/
def Ordered : List Nat → Prop
  | [] => True
  | now :: before => (∀ t ∈ before, t ≤ now) ∧ Ordered before

private theorem filter_twice (l : List Nat) (now t W : Nat) (h : now ≤ t) :
    (l.filter (fun x => now < x + W)).filter (fun x => t < x + W)
      = l.filter (fun x => t < x + W) := by
  rw [List.filter_filter]
  apply List.filter_congr
  intro x _
  by_cases k : t < x + W
  · have : now < x + W := by omega
    simp [k, this]
  · simp [k]

/-- What a supervisor remembers is every restart that still counts. -/
theorem charges_are_live {B W : Nat} : ∀ {fs cs : List Nat}, Ordered fs →
    charges B W fs = some cs → ∀ now, (∀ t ∈ fs, t ≤ now) →
    cs.filter (fun t => now < t + W) = fs.filter (fun t => now < t + W)
  | [], cs, _, h, now, _ => by simp [charges] at h; simp [← h]
  | f :: fs, cs, o, h, now, le => by
    simp only [charges, Option.bind_eq_some_iff] at h
    obtain ⟨old, hold, h⟩ := h
    simp only [charge] at h
    split at h <;> simp at h
    subst h
    have hf := le f (by simp)
    have ih := charges_are_live o.2 hold now (fun t ht => le t (by simp [ht]))
    simp only [List.filter_cons, filter_twice _ _ _ _ hf, ih]

/-- No window of length `W` contains more than `B` restarts, whatever fails and when. -/
theorem window_bound {B W : Nat} : ∀ {fs cs : List Nat}, Ordered fs →
    charges B W fs = some cs → ∀ start,
    (fs.filter (fun t => start ≤ t ∧ t < start + W)).length ≤ B
  | [], _, _, _, _ => by simp
  | f :: fs, cs, o, h, start => by
    simp only [charges, Option.bind_eq_some_iff] at h
    obtain ⟨old, hold, h⟩ := h
    have ih := window_bound o.2 hold start
    by_cases k : start ≤ f ∧ f < start + W
    · simp only [charge] at h
      split at h <;> simp at h
      rename_i room
      rw [charges_are_live o.2 hold f o.1] at room
      have sub : (fs.filter (fun t => start ≤ t ∧ t < start + W)).length
          ≤ (fs.filter (fun t => f < t + W)).length := by
        apply List.Sublist.length_le
        have e : fs.filter (fun t => start ≤ t ∧ t < start + W)
            = (fs.filter (fun t => f < t + W)).filter (fun t => start ≤ t ∧ t < start + W) := by
          rw [List.filter_filter]
          apply List.filter_congr
          intro x _
          by_cases q : start ≤ x ∧ x < start + W
          · have : f < x + W := by omega
            simp [q, this]
          · simp [q]
        rw [e]; exact List.filter_sublist
      simp only [List.filter_cons, k, and_self, decide_true, ite_true, List.length_cons]
      omega
    · simpa [List.filter_cons, k] using ih

/-- Control: counting one charge too many breaks the bound. -/
theorem control_one_too_many :
    charges (1 + 1) 10 [1, 0] = some [1, 0] ∧
    ([1, 0].filter (fun t => 0 ≤ t ∧ t < 0 + 10)).length = 2 := by decide

/-! ## A crash loop -/

/-- The failures of an actor that fails every `p`, the first `n` of them. -/
def steady (p : Nat) : Nat → List Nat
  | 0 => []
  | n + 1 => (n + 1) * p :: steady p n

private theorem steady_le (p : Nat) : ∀ n, ∀ t ∈ steady p n, t ≤ n * p
  | 0, t, h => by simp [steady] at h
  | n + 1, t, h => by
    simp only [steady, List.mem_cons] at h
    rcases h with rfl | h
    · exact Nat.le_refl _
    · have := steady_le p n t h
      have : n * p ≤ (n + 1) * p := Nat.mul_le_mul_right _ (by omega)
      omega

theorem steady_ordered (p : Nat) : ∀ n, Ordered (steady p n)
  | 0 => trivial
  | n + 1 => ⟨fun t h => by
      have := steady_le p n t h
      have : n * p ≤ (n + 1) * p := Nat.mul_le_mul_right _ (by omega)
      omega, steady_ordered p n⟩

/-- Too slow: `B` rounds fill the window, so an old charge always expires in time. -/
private theorem steady_few {B W p : Nat} (slow : W ≤ B * p) : ∀ n m, n ≤ m →
    ((steady p n).filter (fun t => (m + 1) * p < t + W)).length ≤ B - (m + 1 - n) + 0 ∨
    ((steady p n).filter (fun t => (m + 1) * p < t + W)).length = 0
  | 0, m, _ => by simp [steady]
  | n + 1, m, h => by
    by_cases k : (m + 1) * p < (n + 1) * p + W
    · left
      have gap : m + 1 - (n + 1) < B := by
        apply Classical.byContradiction; intro g
        have g' : B ≤ m - n := by omega
        have a : B * p ≤ (m - n) * p := Nat.mul_le_mul_right _ g'
        have b : (m + 1) * p = (m - n) * p + (n + 1) * p := by
          rw [← Nat.add_mul]; congr 1; omega
        omega
      simp only [steady, List.filter_cons, k, decide_true, ite_true, List.length_cons]
      rcases steady_few slow n m (by omega) with i | i <;> omega
    · right
      have all : ∀ t ∈ steady p (n + 1), ¬ (m + 1) * p < t + W := by
        intro t ht
        have := steady_le p (n + 1) t ht
        omega
      simpa using all

/-- A slow crash loop is never stopped, however long it goes on. -/
theorem slow_never_gives_up {B W p : Nat} (hB : 0 < B) (slow : W ≤ B * p) :
    ∀ n, (charges B W (steady p n)).isSome
  | 0 => rfl
  | n + 1 => by
    have ih := slow_never_gives_up hB slow n
    obtain ⟨cs, hcs⟩ := Option.isSome_iff_exists.mp ih
    have live := charges_are_live (steady_ordered p n) hcs ((n + 1) * p)
      (steady_ordered p (n + 1)).1
    have few := steady_few slow n n (Nat.le_refl _)
    have room : (cs.filter (fun t => (n + 1) * p < t + W)).length < B := by
      rw [live]; rcases few with f | f <;> omega
    simp [steady, charges, hcs, charge, room]

/-- A fast one is stopped at failure `B + 1`. -/
theorem fast_gives_up {B W p : Nat} (fast : B * p < W) : charges B W (steady p (B + 1)) = none := by
  cases h : charges B W (steady p (B + 1)) with
  | none => rfl
  | some cs =>
    have bound := window_bound (steady_ordered p (B + 1)) h p
    have all : ∀ n, n ≤ B + 1 →
        ((steady p n).filter (fun t => p ≤ t ∧ t < p + W)).length = n := by
      intro n
      induction n with
      | zero => simp [steady]
      | succ n ih =>
        intro hn
        have a : n * p ≤ B * p := Nat.mul_le_mul_right _ (by omega)
        have b : (n + 1) * p = n * p + p := by rw [Nat.add_mul, Nat.one_mul]
        have k : p ≤ (n + 1) * p ∧ (n + 1) * p < p + W := by omega
        have i := ih (by omega)
        simp only [steady, List.filter_cons, k, and_self, decide_true, ite_true, List.length_cons, i]
    rw [all _ (Nat.le_refl _)] at bound
    omega

theorem gives_up_iff {B W p : Nat} (hB : 0 < B) :
    (∃ n, charges B W (steady p n) = none) ↔ B * p < W := by
  constructor
  · rintro ⟨n, h⟩
    apply Classical.byContradiction; intro slow
    have := slow_never_gives_up hB (Nat.le_of_not_lt slow) n
    simp [h] at this
  · exact fun fast => ⟨B + 1, fast_gives_up fast⟩

/-! ## Nested supervisors

An actor fails after running for `run`. The waits between `B` restarts add up to
`waits`. A supervisor that gives up has seen `B + 1` failures and `B` waits. Its
parent replaces it, and the new one begins with a full budget and the first wait.
The parent therefore sees a loop of its own, and each of its rounds is that long. -/

/-- How long one round takes, seen from a supervisor with `k` more below it. -/
def round (B waits run : Nat) : Nat → Nat
  | 0 => run
  | k + 1 => (B + 1) * round B waits run k + waits

/-- `B` rounds and the waits between them fit in the window, so this level gives up. -/
def Stops (B W waits run k : Nat) : Prop := B * round B waits run k + waits < W

theorem round_eq (B waits run : Nat) : ∀ k,
    B * round B waits run k + waits = (B + 1) ^ k * (B * run + waits)
  | 0 => by simp [round]
  | k + 1 => by
    have ih := round_eq B waits run k
    have : B * round B waits run (k + 1) + waits
        = (B + 1) * (B * round B waits run k + waits) := by
      simp only [round, Nat.mul_add, Nat.add_mul, Nat.one_mul, Nat.mul_left_comm]
      omega
    rw [this, ih, Nat.pow_succ, Nat.mul_comm ((B + 1) ^ k) (B + 1), Nat.mul_assoc]

/-- Same numbers at every level: each level needs a loop `B + 1` times as fast. -/
theorem stopped_iff (B W waits run k : Nat) :
    Stops B W waits run k ↔ (B + 1) ^ k * (B * run + waits) < W := by
  rw [Stops, round_eq]

/-- Chapter 18's starting numbers: 3 restarts in 10 s, waits of 10, 20 and 40 ms.
With five nested supervisors the top one never gives up, even if the actor
fails at once. -/
theorem defaults_five_levels (run : Nat) : ¬ Stops 3 10000 70 run 4 := by
  rw [stopped_iff]; omega

/-- With four, it does if the actor runs for at most 28 ms. -/
theorem defaults_four_levels (run : Nat) : Stops 3 10000 70 run 3 ↔ run ≤ 28 := by
  rw [stopped_iff]; omega

theorem defaults_two_levels (run : Nat) : Stops 3 10000 70 run 1 ↔ run ≤ 809 := by
  rw [stopped_iff]; omega

/-- The repair: a window `B + 1` times as long at each level up. -/
theorem growing_windows (B W waits run k : Nat) (h : Stops B W waits run 0) :
    Stops B ((B + 1) ^ k * W) waits run k := by
  rw [stopped_iff] at *
  simp only [Nat.pow_zero, Nat.one_mul] at h
  exact Nat.mul_lt_mul_of_pos_left h (Nat.pow_pos (Nat.succ_pos B))

/-- And nothing shorter will do for the loops just below the limit. -/
theorem growing_windows_needed (B W waits run k V : Nat) (limit : B * run + waits + 1 = W)
    (short : V ≤ (B + 1) ^ k * (W - 1)) : ¬ Stops B V waits run k := by
  rw [stopped_iff]
  have : W - 1 = B * run + waits := by omega
  rw [this] at short
  omega

/-! ## Different limits at each level

Level 0 is the lowest. `b`, `s` and `w` give each level's restarts, waits and window. -/

def roundOf (b s : Nat → Nat) (run : Nat) : Nat → Nat
  | 0 => run
  | k + 1 => (b k + 1) * roundOf b s run k + s k

def StopsAt (b s w : Nat → Nat) (run k : Nat) : Prop := b k * roundOf b s run k + s k < w k

/-- The rule of chapter 18. A level's window is at least its own limit plus one times
the window below it. If no level allows more restarts than the one below, a loop that
the lowest supervisor stops is stopped at every level. -/
theorem growing_windows_mixed (b s w : Nat → Nat) (run : Nat)
    (limits : ∀ k, b (k + 1) ≤ b k) (waits : ∀ k, s (k + 1) ≤ s k)
    (grow : ∀ k, (b (k + 1) + 1) * w k ≤ w (k + 1)) (h : StopsAt b s w run 0) :
    ∀ k, StopsAt b s w run k
  | 0 => h
  | k + 1 => by
    have ih := growing_windows_mixed b s w run limits waits grow h k
    unfold StopsAt at *
    have g := grow k
    have l := Nat.mul_le_mul_right (roundOf b s run k) (limits k)
    have v := waits k
    have up : (b (k + 1) + 1) * (b k * roundOf b s run k + s k) < (b (k + 1) + 1) * w k :=
      Nat.mul_lt_mul_of_pos_left ih (Nat.succ_pos _)
    have e : b (k + 1) * roundOf b s run (k + 1) + s (k + 1)
        = b (k + 1) * (b k * roundOf b s run k + s k)
          + b (k + 1) * roundOf b s run k + s (k + 1) := by
      simp only [roundOf, Nat.add_mul, Nat.one_mul, Nat.mul_add]; omega
    rw [Nat.add_mul, Nat.one_mul] at up
    omega

/-- Control: a parent that allows more than its child can still restart a loop forever.
The child allows 1 restart in 10 s, the parent 3 in 40 s, and the actor runs for 7 s. -/
theorem control_parent_allows_more :
    1 * 7000 + 10 < 10000 ∧ ¬ 3 * ((1 + 1) * 7000 + 10) + 70 < (3 + 1) * 10000 := by decide

end AttoActors.Supervision
