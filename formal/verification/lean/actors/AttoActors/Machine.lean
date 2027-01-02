/-!
# The actor machine

Many actors, any interleaving, small steps. One step runs one instruction of
one receive, or starts, resumes or cancels one.

* Only one frame of an actor runs at a time. Others may be suspended.
* `write` changes the `live` state only. `await` and `done` commit it.
* `panic` restores the committed state, abandons every suspended receive, and
  keeps the mail that never started. The failed message is not redelivered.
* Each suspension gets a new ticket. A wake must present that ticket.
* An environment choice decides whether a send is admitted, so results hold for
  every mailbox size. Boundedness is not proved here.

`Publish.atCommit` is atto-spec chapter 18: a turn's mail is published when its
state commits. `Publish.immediate` publishes at the send itself.
-/
namespace AttoActors

abbrev Actor := Nat
abbrev Ticket := Nat

/-- What a frame does next. `F` is a saved frame, `S` the state, `M` a message. -/
inductive Instr (S F M : Type) where
  | write (s : S) (next : F)
  | send (target : Actor) (m : M) (next : Bool → F)
  | await (next : F)
  | done
  | panic

/-- The compiled receive of one actor, as a resumable state machine. -/
structure Code (S F M : Type) where
  start : M → F
  step : F → S → Instr S F M

inductive Publish where
  | atCommit
  | immediate
  deriving DecidableEq

structure Program (S F M : Type) where
  code : Actor → Code S F M
  /-- How many receives may be live at once. 1 is `define serial actor`. -/
  limit : Actor → Nat
  publish : Publish

structure ActorState (S F M : Type) where
  live : S
  committed : S
  running : Option F
  parked : List (Ticket × F)
  nextTicket : Ticket
  inbox : List M
  /-- Admitted by the current turn but not published yet. -/
  staged : List (Actor × M)
  /-- Everything this actor has published. A proof device, not runtime data. -/
  sent : List (Actor × M)

abbrev Config (S F M : Type) := Actor → ActorState S F M

inductive Label where
  | start (a : Actor)
  | resume (a : Actor) (t : Ticket)
  | cancel (a : Actor) (t : Ticket)
  | run (a : Actor) (admitted : Bool)
  deriving DecidableEq

def Label.actor : Label → Actor
  | .start a | .resume a _ | .cancel a _ | .run a _ => a

variable {S F M : Type}

def lookup (t : Ticket) : List (Ticket × F) → Option F
  | [] => none
  | (u, f) :: rest => if u = t then some f else lookup t rest

def remove (t : Ticket) (l : List (Ticket × F)) : List (Ticket × F) :=
  l.filter (fun p => p.1 != t)

theorem lookup_mem {t : Ticket} {f : F} : ∀ {l : List (Ticket × F)}, lookup t l = some f → (t, f) ∈ l
  | [], h => by simp [lookup] at h
  | (u, g) :: rest, h => by
    by_cases hu : u = t
    · simp [lookup, hu] at h; simp [hu, h]
    · simp [lookup, hu] at h; exact List.mem_cons_of_mem _ (lookup_mem h)

theorem remove_sub {t : Ticket} {l : List (Ticket × F)} {q} (h : q ∈ remove t l) : q ∈ l :=
  (List.mem_filter.mp h).1

/-- One step of the actor itself: its next record, and the mail it publishes. -/
def localStep (p : Program S F M) (x : ActorState S F M) (l : Label) :
    Option (ActorState S F M × List (Actor × M)) :=
  let code := p.code l.actor
  match l with
  | .start a =>
    match x.running, x.inbox with
    | none, m :: rest =>
      if x.parked.length < p.limit a then
        some ({ x with running := some (code.start m), inbox := rest }, [])
      else none
    | _, _ => none
  | .resume _ t =>
    match x.running, lookup t x.parked with
    | none, some f => some ({ x with running := some f, parked := remove t x.parked }, [])
    | _, _ => none
  | .cancel _ t =>
    match lookup t x.parked with
    | some _ => some ({ x with parked := remove t x.parked }, [])
    | none => none
  | .run _ ok =>
    match x.running with
    | none => none
    | some f =>
      match code.step f x.live with
      | .write s k => some ({ x with live := s, running := some k }, [])
      | .send b m k =>
        if ok then
          match p.publish with
          | .atCommit =>
            some ({ x with running := some (k true), staged := x.staged ++ [(b, m)] }, [])
          | .immediate =>
            some ({ x with running := some (k true), sent := x.sent ++ [(b, m)] }, [(b, m)])
        else some ({ x with running := some (k false) }, [])
      | .await k =>
        some ({ x with committed := x.live, running := none,
                       parked := x.parked ++ [(x.nextTicket, k)], nextTicket := x.nextTicket + 1,
                       staged := [], sent := x.sent ++ x.staged }, x.staged)
      | .done =>
        some ({ x with committed := x.live, running := none,
                       staged := [], sent := x.sent ++ x.staged }, x.staged)
      | .panic =>
        some ({ x with live := x.committed, running := none, parked := [], staged := [] }, [])

def mailFor (b : Actor) (out : List (Actor × M)) : List M :=
  out.filterMap (fun q => if q.1 = b then some q.2 else none)

def deliver (c : Config S F M) (out : List (Actor × M)) : Config S F M :=
  fun b => { c b with inbox := (c b).inbox ++ mailFor b out }

def update (c : Config S F M) (a : Actor) (x : ActorState S F M) : Config S F M :=
  fun b => if b = a then x else c b

def step (p : Program S F M) (c : Config S F M) (l : Label) : Option (Config S F M) :=
  (localStep p (c l.actor) l).map fun r => deliver (update c l.actor r.1) r.2

/-- Run a whole schedule. `none` means some step was not allowed. -/
def exec (p : Program S F M) : Config S F M → List Label → Option (Config S F M)
  | c, [] => some c
  | c, l :: ls => (step p c l).bind (fun c' => exec p c' ls)

/-- A new actor: nothing running, nothing sent, any mail waiting. -/
def fresh (s : S) (mail : List M) : ActorState S F M :=
  { live := s, committed := s, running := none, parked := [], nextTicket := 0,
    inbox := mail, staged := [], sent := [] }

inductive Reachable (p : Program S F M) (c₀ : Config S F M) : Config S F M → Prop where
  | init : Reachable p c₀ c₀
  | step {c c' : Config S F M} (l : Label) :
      Reachable p c₀ c → step p c l = some c' → Reachable p c₀ c'

theorem exec_reachable {p : Program S F M} {c₀ : Config S F M} :
    ∀ (ls : List Label) {c c' : Config S F M},
      Reachable p c₀ c → exec p c ls = some c' → Reachable p c₀ c'
  | [], c, c', h, e => by simp [exec] at e; exact e ▸ h
  | l :: ls, c, c', h, e => by
    simp only [exec, Option.bind_eq_some_iff] at e
    obtain ⟨d, h₁, h₂⟩ := e
    exact exec_reachable ls (.step l h h₁) h₂

/-- To prove a per-actor property of every reachable state, prove it for the
start, for each local step, and for the arrival of mail. -/
theorem local_invariant {p : Program S F M} {c₀ : Config S F M}
    (P : Actor → ActorState S F M → Prop)
    (hinit : ∀ a, P a (c₀ a))
    (hstep : ∀ (l : Label) x y out, P l.actor x → localStep p x l = some (y, out) → P l.actor y)
    (hmail : ∀ a x (ms : List M), P a x → P a { x with inbox := x.inbox ++ ms })
    {c : Config S F M} (h : Reachable p c₀ c) : ∀ a, P a (c a) := by
  induction h with
  | init => exact hinit
  | step l _ e ih =>
    intro a
    simp only [step, Option.map_eq_some_iff] at e
    obtain ⟨⟨y, out⟩, h₁, rfl⟩ := e
    refine hmail a _ _ ?_
    by_cases ha : a = l.actor
    · subst ha; simp only [update, ite_true]; exact hstep l _ _ _ (ih _) h₁
    · simp only [update, ite_eq_right ha]; exact ih a

end AttoActors
