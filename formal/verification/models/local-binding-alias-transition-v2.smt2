; Atto local binding v2: abstract ownership/qualifier transition model.
; Single root, one shared loan, symbolic integer identity/value, operation inputs.
; Does not model allocation, actual parser/checker/emitter, concurrency or scheduling.
(set-logic ALL)
(declare-datatypes () ((State (st (phase Int) (root Int) (value Int) (shared Bool)))))
; phase: 0 uninitialized, 1 live, 2 moved, 3 terminal (dropped or failed init).
; qualifier: 0 const, 1 @, 2 const mut, 3 @mut, 4 @ mut, 5 val, 6 val mut, 7 let, 8 let mut.
; operation: 0 init, 1 rebind, 2 interior write, 3 read, 4 move, 5 drop, 6 borrow, 7 release.
(define-fun rebind ((q Int)) Bool (or (= q 7) (= q 8)))
(define-fun mutate ((q Int)) Bool (or (and (<= 2 q) (<= q 6)) (= q 8)))
(define-fun warnings ((q Int)) Int (ite (= q 6) 1 0))
(define-fun valid ((s State)) Bool
  (and (<= 0 (phase s)) (<= (phase s) 3) (=> (shared s) (= (phase s) 1))))
(define-fun admit ((q Int) (s State) (op Int) (local Bool) (rhs Bool) (composite Bool) (exclusive Bool)) Bool
  (or (and (= op 0) (= (phase s) 0) local)
      (and (= (phase s) 1) local
        (or
          (and (= op 1) (rebind q) rhs (not (shared s)))
          (and (= op 2) (mutate q) rhs composite exclusive (not (shared s)))
          (= op 3)
          (and (or (= op 4) (= op 5) (= op 6)) (not (shared s)))
          (and (= op 7) (shared s))))))
(define-fun step ((q Int) (s State) (op Int) (local Bool) (rhs Bool) (composite Bool) (exclusive Bool) (incoming Int)) State
  (ite (not (admit q s op local rhs composite exclusive)) s
    (ite (= op 0) (ite rhs (st 1 incoming incoming false) (st 3 (root s) (value s) false))
    (ite (= op 1) (st 1 incoming incoming false)
    (ite (= op 2) (st 1 (root s) incoming false)
    (ite (= op 4) (st 2 (root s) (value s) false)
    (ite (= op 5) (st 3 (root s) (value s) false)
    (ite (= op 6) (st 1 (root s) (value s) true)
    (ite (= op 7) (st 1 (root s) (value s) false) s)))))))))
(declare-const q Int)
(declare-const s State)
(declare-const op Int)
(declare-const local Bool)
(declare-const rhs Bool)
(declare-const composite Bool)
(declare-const exclusive Bool)
(declare-const incoming Int)
(assert (and (<= 0 q) (<= q 8) (<= 0 op) (<= op 7) (valid s)))
(define-fun next () State (step q s op local rhs composite exclusive incoming))
(define-fun allowed () Bool (admit q s op local rhs composite exclusive))
; 1-2: permission normalization and identical transitions for every alias.
(push) (assert (and (<= 2 q) (<= q 6)
  (or (not (= allowed (admit 2 s op local rhs composite exclusive)))
      (not (= next (step 2 s op local rhs composite exclusive incoming)))))) (check-sat) (pop)
(push) (assert (and (<= 0 q) (<= q 1)
  (or (not (= allowed (admit 0 s op local rhs composite exclusive)))
      (not (= next (step 0 s op local rhs composite exclusive incoming)))))) (check-sat) (pop)
; 3: transition preserves well-formed state.
(push) (assert (not (valid next))) (check-sat) (pop)
; 4: fixed binding never changes logical root identity after initialization.
(push) (assert (and (<= q 6) (not (= (phase s) 0)) (not (= (root next) (root s))))) (check-sat) (pop)
; 5: rejection stutters.
(push) (assert (and (not allowed) (not (= s next)))) (check-sat) (pop)
; 6: shared loan, foreign domain or missing exclusive authority blocks interior writes.
(push) (assert (and (= op 2) (or (shared s) (not local) (not exclusive)) allowed)) (check-sat) (pop)
; 7: no mutation/move/drop after terminal or moved state.
(push) (assert (and (>= (phase s) 2) allowed)) (check-sat) (pop)
; 8: initialized/moved/dropped roots cannot reinitialize.
(push) (assert (and (not (= (phase s) 0)) (= op 0) allowed)) (check-sat) (pop)
; 9: failed initialization is terminal and cannot publish root/data changes.
(push) (assert (and (= op 0) (= (phase s) 0) local (not rhs)
  (or (not (= (phase next) 3)) (not (= (root next) (root s))) (not (= (value next) (value s)))))) (check-sat) (pop)
; 10: warning is exactly one only for redundant val mut and never an admission condition.
(push) (assert (not (= (warnings q) (ite (= q 6) 1 0)))) (check-sat) (pop)
; 11: a second init after any allowed init cannot execute (including failed init).
(push) (assert (and (= op 0) allowed (admit q next 0 local rhs composite exclusive))) (check-sat) (pop)
; 12: read-only qualifier cannot change interior.
(push) (assert (and (not (mutate q)) (= op 2) allowed)) (check-sat) (pop)
; SAT defect/nonvacuity witnesses: legal interior write, forbidden root write
; if val is incorrectly let-mut, forbidden borrowed write if loan ignored,
; foreign write if isolation ignored, warning elision.
(push) (assert (and (= q 6) (= op 2) allowed (not (= (value next) (value s))))) (check-sat) (pop)
(push) (assert (and (= q 5) (= op 1) (not allowed) (admit 8 s op local rhs composite exclusive))) (check-sat) (pop)
(push) (assert (and (= q 5) (= op 2) (shared s) (not allowed)
  (admit q (st (phase s) (root s) (value s) false) op local rhs composite exclusive))) (check-sat) (pop)
(push) (assert (and (= q 5) (= op 2) (not local) (not allowed) (admit q s op true rhs composite exclusive))) (check-sat) (pop)
(push) (assert (and (= q 6) (not (= (warnings q) 0)))) (check-sat) (pop)
