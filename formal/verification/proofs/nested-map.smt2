; H06/H07. Run with z3 nested-map.smt2
; Uninterpreted functions represent total, deterministic, effect-free values.
; The payload is opaque to outer map. Error and absence stay distinct.
(set-logic ALL)
(declare-datatypes () ((Payload Empty (Value (data Int)))))
(declare-datatypes () ((Outcome (Err (reason Int)) (Ok (payload Payload)))))
(declare-const x Outcome)
(declare-fun f (Payload) Payload)
(declare-fun g (Payload) Payload)
(define-fun map-id ((v Outcome)) Outcome
  (ite ((_ is Ok) v) (Ok (payload v)) v))
(define-fun map-f ((v Outcome)) Outcome
  (ite ((_ is Ok) v) (Ok (f (payload v))) v))
(define-fun map-g ((v Outcome)) Outcome
  (ite ((_ is Ok) v) (Ok (g (payload v))) v))
(define-fun composed ((v Outcome)) Outcome
  (ite ((_ is Ok) v) (Ok (g (f (payload v)))) v))
(push)
(assert (distinct (map-id x) x))
(check-sat) ; unsat
(pop)
(push)
(assert (distinct (map-g (map-f x)) (composed x)))
(check-sat) ; unsat
(pop)
; Mutant that skips a present outer success containing an empty payload.
(push)
(assert (= x (Ok Empty)))
(assert (distinct x (map-f x)))
(check-sat) ; sat
(pop)
; Mutant that reverses callback order.
(push)
(assert (distinct (map-f (map-g x)) (composed x)))
(check-sat) ; sat
(pop)

; Exact signed-i64 domain. Model checked addition followed by subtraction.
; A cancellation rewrite may remove both operations only if the sum fits.
(define-fun fits ((v Int)) Bool (and (<= (- 9223372036854775808) v) (<= v 9223372036854775807)))
(declare-const a Int)
(declare-const b Int)
(assert (and (fits a) (fits b)))
(define-fun original () Outcome
  (ite (fits (+ a b)) (Ok (Value (- (+ a b) b))) (Err 1)))
(define-fun reduced () Outcome (Ok (Value a)))
(push)
(assert (fits (+ a b)))
(assert (distinct original reduced))
(check-sat) ; unsat
(pop)
(push)
(assert (distinct original reduced))
(check-sat) ; sat
(get-value (a b))
(pop)
