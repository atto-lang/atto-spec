; MODEL_ONLY: finite exit-outcome sets for a single callable result region.
; Bits: 0 normal fallthrough, 1 valued return, 2 void return,
; 3 outward loop transfer, 4 exceptional exit.
; Assumes sound summaries; does not establish CFG extraction or exception policy.
(set-logic QF_BV)
(define-sort Exit () (_ BitVec 5))
(define-fun normal () Exit #b00001)
(define-fun value () Exit #b00010)
(define-fun bad () Exit #b01101)
(define-fun has ((s Exit) (m Exit)) Bool (distinct (bvand s m) #b00000))
(define-fun seq ((a Exit) (b Exit)) Exit
  (bvor (bvand a #b11110) (ite (has a normal) b #b00000)))
(define-fun admitted ((s Exit)) Bool
  (and (has s value) (not (has s bad))))
(declare-const a Exit)
(declare-const b Exit)
(declare-const c Exit)
; Associativity of sequencing and branch-union distribution.
(push) (assert (distinct (seq (seq a b) c) (seq a (seq b c)))) (check-sat) (pop)
(push) (assert (distinct (seq (bvor a b) c) (bvor (seq a c) (seq b c)))) (check-sat) (pop)
(push) (assert (distinct (seq a (bvor b c)) (bvor (seq a b) (seq a c)))) (check-sat) (pop)
; Terminal bad outcomes cannot be erased by a later value return.
(push) (assert (has a #b01100)) (assert (admitted (seq a b))) (check-sat) (pop)
; A terminal prefix never evaluates its suffix.
(push) (assert (not (has a normal))) (assert (distinct (seq a b) a)) (check-sat) (pop)
; If both alternatives are admitted, their union is admitted.
(push) (assert (and (admitted a) (admitted b))) (assert (not (admitted (bvor a b)))) (check-sat) (pop)
; No admission from an empty outcome set or fallthrough-only outcome.
(push) (assert (or (admitted #b00000) (admitted normal))) (check-sat) (pop)
; Weakened-rule witnesses: check only the suffix; intersect branches;
; accept a valued return even when a void return is possible.
(push) (assert (and (has a #b01000) (admitted b) (not (admitted (seq a b))))) (check-sat) (pop)
(push) (assert (and (admitted (bvand a b)) (not (admitted (bvor a b))))) (check-sat) (pop)
(push) (assert (and (has a value) (has a #b00100) (not (admitted a)))) (check-sat) (pop)
; Positive controls: ordinary prefix and two branches; value or exception.
(push) (assert (admitted (seq normal value))) (check-sat) (pop)
(push) (assert (admitted (bvor value #b10000))) (check-sat) (pop)
