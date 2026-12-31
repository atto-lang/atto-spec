; Abstract issuance stamps for a single ledger; not pointer identity refinement.
; An incarnation may reuse session and ordinal numbers, never their complete stamp.
(set-logic QF_LIA)
(declare-const limit Int)
(declare-const gen Int)
(declare-const last Int)
(declare-const session Int)
(declare-const ordinal Int)
; Phase 0 absent, 1 owned, 2 pending; committed is a pending subphase.
(declare-const phase Int)
(declare-const retired Bool)
; Arbitrary historically issued stamp; kind 0 owner, 1 pending.
(declare-const hg Int)
(declare-const hs Int)
(declare-const ho Int)
(declare-const hk Int)
(define-fun bounds () Bool
  (and (<= 1 limit 9223372036854775807) (<= 1 gen limit)
       (<= 0 last limit) (<= 0 phase 2) (<= 0 ordinal limit)
       (=> (distinct phase 0) (<= 1 session last))
       (=> (= phase 2) (> ordinal 0)) (=> retired (= phase 0))))
; History frontier for the live slot: during pending, the only stamp at its
; current ordinal is pending; an owned successor has not yet been issued.
(define-fun history () Bool
  (and (<= 1 hg gen) (<= 1 hs limit) (<= 0 ho limit) (<= 0 hk 1)
       (=> (= hg gen) (<= hs last))
       (=> (and (= hg gen) (= hs session) (distinct phase 0))
           (and (<= ho ordinal) (=> (and (= phase 2) (= ho ordinal)) (= hk 1))))))
(define-fun same ((g Int) (s Int) (o Int) (k Int)) Bool
  (and (= hg g) (= hs s) (= ho o) (= hk k)))
(define-fun can_open () Bool (and (not retired) (< last limit)))
(define-fun can_prepare () Bool (and (not retired) (= phase 1) (< ordinal limit)))
(define-fun can_reply () Bool (and (not retired) (= phase 2)))
(define-fun can_restart () Bool (and (not retired) (< gen limit)))
(assert bounds)
(assert history)
; No historical stamp can equal a fresh open, prepare or correlated reply stamp.
(push) (assert can_open) (assert (same gen (+ last 1) 0 0)) (check-sat) (pop)
(push) (assert can_prepare) (assert (same gen session (+ ordinal 1) 1)) (check-sat) (pop)
(push) (assert can_reply) (assert (same gen session ordinal 0)) (check-sat) (pop)
; After restart even the first session with reused counters is fresh.
(push) (assert can_restart) (assert (same (+ gen 1) 1 0 0)) (check-sat) (pop)
; Counter increment bounds and fail-closed exhaustion guards.
(push) (assert can_open) (assert (> (+ last 1) limit)) (check-sat) (pop)
(push) (assert can_prepare) (assert (> (+ ordinal 1) limit)) (check-sat) (pop)
(push) (assert can_restart) (assert (> (+ gen 1) limit)) (check-sat) (pop)
(push) (assert retired) (assert (or can_open can_prepare can_reply can_restart)) (check-sat) (pop)
; Every mint/restart guard is satisfiable.
(push) (assert can_open) (check-sat) (pop)
(push) (assert can_prepare) (check-sat) (pop)
(push) (assert can_reply) (check-sat) (pop)
(push) (assert can_restart) (check-sat) (pop)
; Defective stamp witnesses: omit generation, reuse session, skip ordinal increment,
; or fail to distinguish pending from successor ownership.
(push) (assert can_restart) (assert (= hs 1)) (assert (= ho 0)) (assert (= hk 0)) (check-sat) (pop)
(push) (assert can_open) (assert (same gen last 0 0)) (check-sat) (pop)
(push) (assert can_prepare) (assert (same gen session ordinal 1)) (check-sat) (pop)
(push) (assert can_reply) (assert (same gen session ordinal 1)) (check-sat) (pop)
