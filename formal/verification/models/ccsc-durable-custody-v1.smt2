; DOW-014 / DOW-013: inductive local custody/count and replay bounds.
; MODEL_ONLY: mathematical integers; one selected transition, arbitrary
; nonnegative aggregate remainder. S/R are logical owner classes, M mailbox,
; D irrevocably reclaimed. Atomic operation, complete honest liveness input,
; trusted authority and persisted high-water mark assumed. Not an allocator,
; proof of cryptographic authentication, storage crash safety or Rust refinement.
(set-logic QF_LIA)
(set-option :produce-models true)
(declare-const a Int)
(declare-const s Int)
(declare-const m Int)
(declare-const r Int)
(declare-const d Int)
(declare-const seq Int)
(declare-const floor Int)
(declare-const n Int)
(declare-const through Int)
(declare-const oldest Int)
(declare-const pendingId Int)
(declare-const requestId Int)
(declare-const actorEpoch Int)
(declare-const expectedActorEpoch Int)
(declare-const vmEpoch Int)
(declare-const expectedVmEpoch Int)
(declare-const authority Bool)
(declare-const sourceLive Bool)
(declare-const receiverLive Bool)
(define-fun inv ((aa Int) (ss Int) (mm Int) (rr Int) (dd Int) (qq Int) (ff Int)) Bool
  (and (>= aa 0) (>= ss 0) (>= mm 0) (>= rr 0) (>= dd 0)
       (= aa (+ ss mm rr dd))
       (>= ff 0) (>= qq ff) (<= mm (- qq ff))))
(assert (inv a s m r d seq floor))
(define-fun validAccept () Bool
  (and (> m 0) receiverLive authority (= actorEpoch expectedActorEpoch)
       (= vmEpoch expectedVmEpoch)))

; allocate
(push)
(assert (not (inv (+ a 1) (+ s 1) m r d seq floor)))
(check-sat)
(pop)

; commit
(push)
(assert (and (> s 0) sourceLive receiverLive authority (not (inv a (- s 1) (+ m 1) r d (+ seq 1) floor))))
(check-sat)
(pop)

; accept
(push)
(assert (and validAccept (not (inv a s (- m 1) (+ r 1) d seq floor))))
(check-sat)
(pop)

; return
(push)
(assert (and (> m 0) sourceLive authority (not (inv a (+ s 1) (- m 1) r d seq floor))))
(check-sat)
(pop)

; reclaim
(push)
(assert (and (> m 0) (not sourceLive) (not receiverLive) authority (not (inv a s (- m 1) r (+ d 1) seq floor))))
(check-sat)
(pop)

; source retirement batch
(push)
(assert (and (<= 0 n) (<= n s) (not sourceLive) (not (inv a (- s n) m r (+ d n) seq floor))))
(check-sat)
(pop)

; receiver retirement batch
(push)
(assert (and (<= 0 n) (<= n r) (not receiverLive) (not (inv a s m (- r n) (+ d n) seq floor))))
(check-sat)
(pop)

; compaction capacity (oldest pending and all pending distinct IDs in suffix implies m <= seq-oldest+1; assume proven index census)
(push)
(assert (and (<= floor through) (<= through seq) (or (= m 0) (and (> oldest through) (<= oldest seq) (<= m (+ (- seq oldest) 1)))) (not (inv a s m r d seq through))))
(check-sat)
(pop)

; compaction cannot erase selected pending ID (authoritative min witness)
(push)
(assert (and (> m 0) (> oldest through) (>= pendingId oldest) (<= pendingId through)))
(check-sat)
(pop)

; persisted high-water rejects old IDs
(push)
(assert (and (<= requestId seq) (= requestId (+ seq 1))))
(check-sat)
(pop)

; matching actor and VM epoch are necessary for acceptance
(push)
(assert (and validAccept (or (not (= actorEpoch expectedActorEpoch)) (not (= vmEpoch expectedVmEpoch)))))
(check-sat)
(pop)

; negative: omit source debit
(push)
(assert (and (> s 0) (not (inv a s (+ m 1) r d (+ seq 1) floor))))
(check-sat)
(pop)

; negative: double credit on acceptance
(push)
(assert (and validAccept (not (inv a s (- m 1) (+ r 2) d seq floor))))
(check-sat)
(pop)

; negative: lost reclaim accounting
(push)
(assert (and (> m 0) (not (inv a s (- m 1) r d seq floor))))
(check-sat)
(pop)

; negative: compact pending ID without oldest guard
(push)
(assert (and (> m 0) (> pendingId floor) (<= pendingId seq) (<= pendingId through) (<= through seq)))
(check-sat)
(pop)

; negative: reset watermark on restart allows old transfer ID 1
(push)
(assert (and (>= seq 1) (= requestId 1) (= requestId (+ 0 1))))
(check-sat)
(pop)

; negative: ignore VM epoch
(push)
(assert (and (> m 0) receiverLive authority (= actorEpoch expectedActorEpoch) (not (= vmEpoch expectedVmEpoch))))
(check-sat)
(pop)
(exit)
