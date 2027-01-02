; One construction transaction, one in-flight allocation, monotone ticket.
; Abstract successful acquisition/cleanup events, not a physical allocator proof.
(set-logic QF_LIA)
; phase: 0 building, 1 rolling back, 2 published, 3 aborted.
(declare-const cap Int)
(declare-const p Int)
(declare-const n Int)
(declare-const live Int)
(declare-const freed Int)
(declare-const pending Bool)
(declare-const ticket Int)
(declare-const supplied Int)
(declare-const slot Int)
(declare-const op Int)
(define-fun inv ((q Int) (k Int) (l Int) (f Int) (a Bool) (t Int)) Bool
 (and (<= 0 q 3) (<= 0 l k cap) (= (+ l f) k) (>= f 0)
  (<= 0 t 1024)
  (=> a (and (<= q 1) (< k cap) (> t 0)))
  (=> (= q 0) (= l k))
  (=> (= q 2) (and (= k cap) (= l k) (not a)))
  (=> (= q 3) (and (= l 0) (not a)))))
; 0 begin, 1 allocation success, 2 allocation failure, 3 cancel,
; 4 release last slot, 5 finish rollback, 6 publish.
(define-fun begin () Bool (and (= op 0) (= p 0) (not pending) (< n cap) (< ticket 1024)))
(define-fun success () Bool (and (= op 1) pending (= supplied ticket)))
(define-fun failure () Bool (and (= op 2) pending (= supplied ticket)))
(define-fun cancel () Bool (and (= op 3) (= p 0)))
(define-fun release () Bool (and (= op 4) (= p 1) (not pending) (> live 0) (= slot (- live 1))))
(define-fun finish () Bool (and (= op 5) (= p 1) (not pending) (= live 0)))
(define-fun publish () Bool (and (= op 6) (= p 0) (= n cap) (not pending)))
(define-fun enabled () Bool (or begin success failure cancel release finish publish))
(define-fun np () Int (ite cancel 1 (ite publish 2 (ite finish 3 p))))
(define-fun nn () Int (+ n (ite success 1 0)))
(define-fun nl () Int (+ live (ite success 1 0) (ite release (- 1) 0)))
(define-fun nf () Int (+ freed (ite release 1 0)))
(define-fun na () Bool (ite begin true (ite (or success failure) false pending)))
(define-fun nt () Int (+ ticket (ite begin 1 0)))
(define-fun rank ((q Int) (l Int) (a Bool)) Int (ite (= q 1) (+ (* 2 l) (ite a 4 1)) 0))
(assert (and (<= 1 cap 256) (inv p n live freed pending ticket)))
; Inductive conservation and phase safety.
(push 1) (assert (not (inv np nn nl nf na nt))) (check-sat) (pop 1)
; Denial is atomic.
(push 1) (assert (not enabled)) (assert (or (distinct np p) (distinct nn n) (distinct nl live) (distinct nf freed) (distinct na pending) (distinct nt ticket))) (check-sat) (pop 1)
; Cancellation forbids new allocation and publication.
(push 1) (assert (= p 1)) (assert (or begin publish)) (check-sat) (pop 1)
; Pending allocation prevents finalization or cleanup release.
(push 1) (assert pending) (assert (or finish release publish)) (check-sat) (pop 1)
; A late success after cancellation must become a live obligation.
(push 1) (assert (= p 1)) (assert success) (assert (or (distinct nl (+ live 1)) (distinct nn (+ n 1)) na (distinct np 1))) (check-sat) (pop 1)
; Stale or duplicate completion cannot settle an allocation.
(push 1) (assert (or (not pending) (distinct supplied ticket))) (assert (or success failure)) (check-sat) (pop 1)
; Enabled rollback progress strictly decreases natural rank.
(push 1) (assert (= p 1)) (assert enabled) (assert (>= (rank np nl na) (rank p live pending))) (check-sat) (pop 1)
; Terminals are sticky.
(push 1) (assert (>= p 2)) (assert enabled) (check-sat) (pop 1)
; Ticket exhaustion cannot wrap or reissue.
(push 1) (assert (= ticket 1024)) (assert begin) (check-sat) (pop 1)
; Nonvacuity: cancellation while pending, late success, late failure, final rollback.
(push 1) (assert cancel) (assert pending) (check-sat) (pop 1)
(push 1) (assert (= p 1)) (assert success) (check-sat) (pop 1)
(push 1) (assert (= p 1)) (assert failure) (check-sat) (pop 1)
(push 1) (assert finish) (check-sat) (pop 1)
; Mutant witnesses: finalize while pending; forget late success; accept stale ticket.
(push 1) (assert (= p 1)) (assert pending) (assert (= live 0)) (assert (not (inv 3 n live freed pending ticket))) (check-sat) (pop 1)
(push 1) (assert (= p 1)) (assert success) (assert (not (inv p nn live freed false ticket))) (check-sat) (pop 1)
(push 1) (assert pending) (assert (= op 1)) (assert (distinct supplied ticket)) (assert (not enabled)) (check-sat) (pop 1)
