; Abstract multi-slot issuance history, pointwise induction over arbitrary IDs.
; No capacity, mailbox, allocation identity or scheduler refinement claim.
; Z3 4.8.12 restricts its constant-array extension under QF_AUFLIA.
; ALL retains the same quantifier-free formula and constant-array semantics.
(set-logic ALL)
(declare-const limit Int)
(declare-const g Int)
(declare-const last Int)
(declare-const retired Bool)
(declare-const phases (Array Int Int))
(declare-const ords (Array Int Int))
(declare-const site Int)
(declare-const observer Int)
(declare-const hg Int)
(declare-const hs Int)
(declare-const ho Int)
(declare-const hk Int)
(declare-const op Int)
(define-fun global ((gen Int) (last Int) (ret Bool)) Bool
  (and (<= 1 limit 9223372036854775807) (<= 1 gen limit)
       (<= 0 last limit) (=> ret (= gen limit))))
(define-fun valid ((i Int) (last Int) (ret Bool) (ps (Array Int Int)) (os (Array Int Int))) Bool
  (let ((p (select ps i)) (o (select os i)))
    (and (<= 0 p 2) (<= 0 o limit)
         (=> (= p 0) (= o 0)) (=> (> p 0) (and (not ret) (<= 1 i last)))
         (=> (= p 2) (> o 0)))))
(define-fun history ((gen Int) (last Int) (ps (Array Int Int)) (os (Array Int Int))
                     (hg Int) (hs Int) (ho Int) (hk Int)) Bool
  (and (<= 1 hg gen) (<= 1 hs limit) (<= 0 ho limit) (<= 0 hk 1)
       (=> (= hk 1) (> ho 0)) (=> (= hg gen) (<= hs last))
       (=> (and (= hg gen) (> (select ps hs) 0))
           (and (<= ho (select os hs))
                (=> (and (= (select ps hs) 2) (= ho (select os hs))) (= hk 1))))))
; 0 open, 1 prepare, 2 reply, 3 settle/retire slot, 4 restart, 5 retire ledger.
(define-fun target () Int (ite (= op 0) (+ last 1) site))
(define-fun enabled () Bool
  (and (not retired)
       (or (and (= op 0) (< last limit))
           (and (= op 1) (= (select phases site) 1) (< (select ords site) limit))
           (and (= op 2) (= (select phases site) 2))
           (and (= op 3) (> (select phases site) 0))
           (and (= op 4) (< g limit))
           (and (= op 5) (= g limit)))))
(define-fun ng () Int (ite (and enabled (= op 4)) (+ g 1) g))
(define-fun nl () Int (ite (not enabled) last (ite (= op 0) (+ last 1) (ite (= op 4) 0 last))))
(define-fun nt () Bool (or retired (and enabled (= op 5))))
(define-fun nextp () Int (ite (= op 1) 2 (ite (= op 3) 0 1)))
(define-fun nexto () Int (ite (or (= op 0) (= op 3)) 0 (ite (= op 1) (+ (select ords target) 1) (select ords target))))
(define-fun zero () (Array Int Int) ((as const (Array Int Int)) 0))
(define-fun nps () (Array Int Int) (ite (not enabled) phases (ite (>= op 4) zero (store phases target nextp))))
(define-fun nos () (Array Int Int) (ite (not enabled) ords (ite (>= op 4) zero (store ords target nexto))))
(define-fun mint () Bool (and enabled (<= 0 op 2)))
(define-fun nk () Int (ite (= op 1) 1 0))
(assert (global g last retired))
; Arbitrary observer and historical slot, plus target. These are instances of the
; universal invariant; no finite enumeration or fixed number of live sessions.
(assert (valid observer last retired phases ords))
(assert (valid site last retired phases ords))
(assert (valid target last retired phases ords))
(assert (valid hs last retired phases ords))
; Initial state, empty history.
(push) (assert (not (and (global 1 0 false) (valid observer 0 false zero zero)))) (check-sat) (pop)
(push) (assert (history 1 0 zero zero hg hs ho hk)) (check-sat) (pop)
; Preservation of global state and arbitrary pointwise invariant.
(push) (assert (not (global ng nl nt))) (check-sat) (pop)
(push) (assert (not (valid observer nl nt nps nos))) (check-sat) (pop)
; All previously issued stamps satisfy the new history frontier.
(push) (assert (history g last phases ords hg hs ho hk))
(assert (not (history ng nl nps nos hg hs ho hk))) (check-sat) (pop)
; New issuance is in the frontier and distinct from old history.
(push) (assert mint) (assert (not (history ng nl nps nos ng target nexto nk))) (check-sat) (pop)
(push) (assert mint) (assert (history g last phases ords hg hs ho hk))
(assert (and (= hg ng) (= hs target) (= ho nexto) (= hk nk))) (check-sat) (pop)
; Local operations preserve other slots; denied operations are exact no-ops.
(push) (assert (and enabled (< op 4) (distinct observer target)))
(assert (or (distinct (select nps observer) (select phases observer)) (distinct (select nos observer) (select ords observer)))) (check-sat) (pop)
(push) (assert (not enabled)) (assert (or (distinct ng g) (distinct nl last) (distinct nt retired) (distinct nps phases) (distinct nos ords))) (check-sat) (pop)
; Nonvacuity for all six actions and multiple simultaneously live slots.
(push) (assert enabled) (assert (= op 0)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 3)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 4)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 5)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (assert (distinct observer site)) (assert (= (select phases observer) 1)) (check-sat) (pop)
; Mutant witnesses: reset without generation advance, skip ordinal increment,
; update another live slot on prepare, reuse pending kind for successor.
(push) (assert enabled) (assert (= op 4)) (assert (history g last phases ords hg hs ho hk))
(assert (not (history g 0 zero zero hg hs ho hk))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (assert (history g last phases ords hg hs ho hk))
(assert (and (= hg g) (= hs site) (= ho (select ords site)) (= hk 0)))
(assert (not (history g last (store phases site 2) ords hg hs ho hk))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (assert (distinct observer site)) (assert (= (select phases observer) 1))
(assert (distinct (select (store phases observer 2) observer) (select phases observer))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (history g last phases ords hg hs ho hk))
(assert (and (= hg g) (= hs site) (= ho (select ords site)) (= hk 1))) (check-sat) (pop)
