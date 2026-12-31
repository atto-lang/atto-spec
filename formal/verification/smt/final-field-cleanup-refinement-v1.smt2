; MODEL_ONLY: parametric prefix induction linking identity and count models.
; For any finite sequence of statuses 0 absent, 1 live, 2 destroyed,
; fold initialized/destroyed/live counts and all-live/no-live flags.
; The base and arbitrary successor obligations below justify induction on
; prefix length. The single-store delta is proven for every prefix, then
; used at N to compare the abstract guards. No compiler refinement claim.
(set-logic QF_LIA)
(declare-const k Int)
(declare-const N Int)
(declare-const i Int)
(declare-const x Int)
(declare-const y Int)
(declare-const A Int)
(declare-const D Int)
(declare-const L Int)
(declare-const Ap Int)
(declare-const Dp Int)
(declare-const B Bool)
(declare-const Z Bool)
(declare-const absent-seen Bool)
(declare-const mode Int) ; 0 no store, 1 initialize, 2 destroy
(define-fun valid ((v Int)) Bool (and (<= 0 v) (<= v 2)))
(define-fun a ((v Int)) Int (ite (= v 0) 0 1))
(define-fun d ((v Int)) Int (ite (= v 2) 1 0))
(define-fun l ((v Int)) Int (ite (= v 1) 1 0))
(define-fun prefix ((n Int) (ac Int) (dc Int) (lc Int) (all Bool) (none Bool) (missing Bool)) Bool
  (and (<= 0 dc) (<= 0 lc) (= ac (+ dc lc)) (<= ac n)
       (= all (= lc n)) (= none (= lc 0)) (= missing (< ac n))))
; Base and successor of the fold, without any bound on k or N.
(push) (assert (not (prefix 0 0 0 0 true true false))) (check-sat) (pop)
(push)
(assert (and (<= 0 k) (valid x) (prefix k A D L B Z absent-seen)))
(assert (not (prefix (+ k 1) (+ A (a x)) (+ D (d x)) (+ L (l x))
                     (and B (= x 1)) (and Z (not (= x 1))) (or absent-seen (= x 0)))))
(check-sat) (pop)
; Single admitted store: in-range identity, old status checked at the slot.
; A' and D' are the folds over the updated prefix, not free endpoint claims.
(define-fun da ((n Int)) Int (ite (and (= mode 1) (< i n)) 1 0))
(define-fun dd ((n Int)) Int (ite (and (= mode 2) (< i n)) 1 0))
(define-fun store-context () Bool
  (and (<= 0 k) (< k N) (<= 0 mode) (<= mode 2)
       (=> (distinct mode 0) (and (<= 0 i) (< i N)))
       (valid x)
       (=> (and (= k i) (= mode 1)) (= x 0))
       (=> (and (= k i) (= mode 2)) (= x 1))
       (= y (ite (and (= k i) (= mode 1)) 1
                 (ite (and (= k i) (= mode 2)) 2 x)))))
(push)
(assert (and (<= 0 mode) (<= mode 2) (=> (distinct mode 0) (<= 0 i))))
(assert (or (distinct (da 0) 0) (distinct (dd 0) 0))) (check-sat) (pop)
(push)
(assert store-context) (assert (and (= Ap (+ A (da k))) (= Dp (+ D (dd k)))))
(assert (distinct (+ Ap (a y)) (+ A (a x) (da (+ k 1))))) (check-sat) (pop)
(push)
(assert store-context) (assert (and (= Ap (+ A (da k))) (= Dp (+ D (dd k)))))
(assert (distinct (+ Dp (d y)) (+ D (d x) (dd (+ k 1))))) (check-sat) (pop)
; Endpoints after the two inductions: guard equivalence follows from the
; proved prefix relation, with independent per-index admission for init/drop.
(declare-const p Int)
(declare-const op Int)
(declare-const fresh Bool)
(declare-const live Bool)
(define-fun endpoint () Bool
  (and (<= 0 N) (prefix N A D L B Z absent-seen)
       (<= 0 p) (<= p 3) (=> (= p 0) (= D 0))
       (=> fresh absent-seen) (=> live (not Z))))
(define-fun ii () Bool (and (= p 0) (= op 0) fresh))
(define-fun ci () Bool (and (= p 0) (= op 0) fresh (< A N)))
(define-fun id () Bool (and (= p 1) (= op 2) live))
(define-fun cd () Bool (and (= p 1) (= op 2) live (< D A)))
(define-fun ip () Bool (and (= p 0) (= op 4) B))
(define-fun cp () Bool (and (= p 0) (= op 4) (= A N)))
(define-fun iff () Bool (and (= p 1) (= op 3) Z))
(define-fun cf () Bool (and (= p 1) (= op 3) (= D A)))
(push) (assert endpoint) (assert (distinct ii ci)) (check-sat) (pop)
(push) (assert endpoint) (assert (distinct id cd)) (check-sat) (pop)
(push) (assert endpoint) (assert (distinct ip cp)) (check-sat) (pop)
(push) (assert endpoint) (assert (distinct iff cf)) (check-sat) (pop)
; Negative controls: forgetting identity, or using counts inconsistent with
; the fold, admits a counterexample; actual cleanup and N=0 remain possible.
(push) (assert endpoint) (assert (and (= p 0) (= op 0) (not fresh) (< A N))) (check-sat) (pop)
(push) (assert endpoint) (assert (and (= p 1) (= op 2) (not live) (< D A))) (check-sat) (pop)
(push) (assert endpoint) (assert (and (= N 0) ip)) (check-sat) (pop)
(push) (assert endpoint) (assert (and (> N 8) id)) (check-sat) (pop)
