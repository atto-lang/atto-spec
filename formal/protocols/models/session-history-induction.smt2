; Single-slot abstract issuance history. Integers bounded by signed i64.
; Historical stamps are arbitrary members of the issuance history, not forged inputs.
(set-logic QF_LIA)
(declare-const limit Int)
(declare-const g Int)
(declare-const last Int)
(declare-const s Int)
(declare-const o Int)
(declare-const p Int)
(declare-const retired Bool)
(declare-const hg Int)
(declare-const hs Int)
(declare-const ho Int)
(declare-const hk Int)
(declare-const op Int)
; Phase 0 absent, 1 owned, 2 pending. Kind 0 owner, 1 pending.
(define-fun valid ((g Int) (last Int) (s Int) (o Int) (p Int) (ret Bool)) Bool
  (and (<= 1 limit 9223372036854775807) (<= 1 g limit) (<= 0 last limit)
       (<= 0 p 2) (<= 0 o limit) (=> (= p 0) (and (= s 0) (= o 0)))
       (=> (> p 0) (<= 1 s last)) (=> (= p 2) (> o 0))
       (=> ret (and (= p 0) (= g limit)))))
(define-fun history ((g Int) (last Int) (s Int) (o Int) (p Int)
                     (hg Int) (hs Int) (ho Int) (hk Int)) Bool
  (and (<= 1 hg g) (<= 1 hs limit) (<= 0 ho limit) (<= 0 hk 1)
       (=> (= hk 1) (> ho 0)) (=> (= hg g) (<= hs last))
       (=> (and (= hg g) (= hs s) (> p 0))
           (and (<= ho o) (=> (and (= p 2) (= ho o)) (= hk 1))))))
; 0 open, 1 prepare, 2 reply, 3 settle/retire slot, 4 restart, 5 retire ledger.
(define-fun enabled ((k Int)) Bool
  (and (not retired)
    (or (and (= k 0) (= p 0) (< last limit))
        (and (= k 1) (= p 1) (< o limit))
        (and (= k 2) (= p 2))
        (and (= k 3) (> p 0))
        (and (= k 4) (< g limit))
        (and (= k 5) (= g limit)))))
(define-fun ng () Int (ite (= op 4) (+ g 1) g))
(define-fun nl () Int (ite (= op 4) 0 (ite (= op 0) (+ last 1) last)))
(define-fun ns () Int (ite (>= op 3) 0 (ite (= op 0) (+ last 1) s)))
(define-fun no () Int (ite (or (= op 0) (>= op 3)) 0 (ite (= op 1) (+ o 1) o)))
(define-fun np () Int (ite (>= op 3) 0 (ite (= op 1) 2 1)))
(define-fun nt () Bool (= op 5))
(define-fun mint () Bool (<= 0 op 2))
(define-fun nk () Int (ite (= op 1) 1 0))
(assert (valid g last s o p retired))
; Initial state and empty historical set (no stamp satisfies the frontier).
(push) (assert (not (valid 1 0 0 0 0 false))) (check-sat) (pop)
(push) (assert (history 1 0 0 0 0 hg hs ho hk)) (check-sat) (pop)
; Bounds preserved for every enabled action.
(push) (assert (enabled op)) (assert (not (valid ng nl ns no np nt))) (check-sat) (pop)
; Old history preserved, including after a restart or retirement.
(push) (assert (enabled op)) (assert (history g last s o p hg hs ho hk))
(assert (not (history ng nl ns no np hg hs ho hk))) (check-sat) (pop)
; Freshly issued stamp satisfies the new frontier.
(push) (assert (enabled op)) (assert mint)
(assert (not (history ng nl ns no np ng ns no nk))) (check-sat) (pop)
; No new stamp equals an arbitrary old stamp.
(push) (assert (enabled op)) (assert mint) (assert (history g last s o p hg hs ho hk))
(assert (and (= hg ng) (= hs ns) (= ho no) (= hk nk))) (check-sat) (pop)
; Retired ledger cannot admit an action.
(push) (assert retired) (assert (enabled op)) (check-sat) (pop)
; Nonvacuity of each action.
(push) (assert (enabled 0)) (check-sat) (pop)
(push) (assert (enabled 1)) (check-sat) (pop)
(push) (assert (enabled 2)) (check-sat) (pop)
(push) (assert (enabled 3)) (check-sat) (pop)
(push) (assert (enabled 4)) (check-sat) (pop)
(push) (assert (enabled 5)) (check-sat) (pop)
; Counterexample to resetting the session frontier without incrementing generation.
(push) (assert (enabled 4)) (assert (history g last s o p hg hs ho hk))
(assert (not (history g 0 0 0 0 hg hs ho hk))) (check-sat) (pop)
; Counterexample to incrementing neither the prepare ordinal nor the kind frontier.
(push) (assert (enabled 1)) (assert (history g last s o p hg hs ho hk))
(assert (not (history g last s o 2 hg hs ho hk))) (check-sat) (pop)
; Counterexample to publishing the reply with the pending kind.
(push) (assert (enabled 2)) (assert (history g last s o p hg hs ho hk))
(assert (and (= hg g) (= hs s) (= ho o) (= hk 1))) (check-sat) (pop)
