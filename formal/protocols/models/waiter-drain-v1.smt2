; MODEL_ONLY: arbitrary finite pre-admitted physical debt and waiter population.
; One-shot waiters; serialized abstract registration, publication and delivery.
; Withdraw is an observer action, not physical cancellation or resource refund.
; No weak-memory, scheduler fairness, runtime refinement or reclamation proof.
(set-logic QF_LIA)
(declare-const n Int)
(declare-const w Int)
(declare-const debt Int)
(declare-const closed Bool)
(declare-const published Bool)
(declare-const idle Int)
(declare-const seen Int)
(declare-const parked Int)
(declare-const ready Int)
(declare-const delivered Int)
(declare-const withdrawn Int)
(declare-const op Int)
(define-fun good ((d Int) (c Bool) (p Bool) (i Int) (s Int) (k Int) (r Int) (v Int) (x Int)) Bool
 (and (>= n 0) (>= w 0) (<= 0 d n) (>= i 0) (>= s 0) (>= k 0) (>= r 0) (>= v 0) (>= x 0)
      (= (+ i s k r v x) w) (=> p (and c (= d 0) (= k 0))) (=> (not p) (= (+ r v) 0))))
; close, physical settlement, publish, observe, arm, deliver, withdraw-seen,
; withdraw-parked, withdraw-ready. All transitions are linearized.
(define-fun enabled () Bool
 (or (and (= op 0) (not closed)) (and (= op 1) (> debt 0))
     (and (= op 2) closed (= debt 0) (not published))
     (and (= op 3) (> idle 0)) (and (= op 4) (> seen 0))
     (and (= op 5) (> ready 0)) (and (= op 6) (> seen 0))
     (and (= op 7) (> parked 0)) (and (= op 8) (> ready 0))))
(define-fun nd () Int (- debt (ite (= op 1) 1 0)))
(define-fun nc () Bool (or closed (= op 0)))
(define-fun np () Bool (or published (= op 2)))
(define-fun ni () Int (- idle (ite (= op 3) 1 0)))
(define-fun ns () Int (+ seen (ite (and (= op 3) (not published)) 1 0) (ite (or (= op 4) (= op 6)) (- 1) 0)))
(define-fun nk () Int (ite (= op 2) 0 (+ parked (ite (and (= op 4) (not published)) 1 0) (ite (= op 7) (- 1) 0))))
(define-fun nr () Int (+ ready (ite (= op 2) parked 0) (ite (and (or (= op 3) (= op 4)) published) 1 0) (ite (or (= op 5) (= op 8)) (- 1) 0)))
(define-fun nv () Int (+ delivered (ite (= op 5) 1 0)))
(define-fun nx () Int (+ withdrawn (ite (<= 6 op 8) 1 0)))
; rank counts remaining effective transitions, not elapsed time.
(define-fun rank ((d Int) (c Bool) (p Bool) (i Int) (s Int) (k Int) (r Int)) Int
 (+ d (ite c 0 1) (ite p 0 1) (* 3 i) (* 2 s) k r))
(assert (good debt closed published idle seen parked ready delivered withdrawn))
; Base and inductive safety.
(push) (assert (not (good n false false w 0 0 0 0 0))) (check-sat) (pop)
(push) (assert enabled) (assert (not (good nd nc np ni ns nk nr nv nx))) (check-sat) (pop)
; Publication requires closed, physically settled debt; no stranded parked waiter.
(push) (assert enabled) (assert np) (assert (or (not nc) (distinct nd 0) (distinct nk 0))) (check-sat) (pop)
; Observer operations cannot discharge physical debt.
(push) (assert enabled) (assert (<= 3 op 8)) (assert (distinct nd debt)) (check-sat) (pop)
; Delivery or withdrawal consumes exactly one waiter; never both on one transition.
(push) (assert enabled) (assert (or (< nv delivered) (< nx withdrawn) (distinct (+ (- nv delivered) (- nx withdrawn)) (ite (or (= op 5) (<= 6 op 8)) 1 0)))) (check-sat) (pop)
; Abstract progress and strict rank descent (publication moves parked to ready).
(push) (assert enabled) (assert (>= (rank nd nc np ni ns nk nr) (rank debt closed published idle seen parked ready))) (check-sat) (pop)
(push) (assert (or (< (rank debt closed published idle seen parked ready) 0) (> (rank debt closed published idle seen parked ready) (+ n 2 (* 3 w))))) (check-sat) (pop)
(push) (assert (or (not published) (< (+ delivered withdrawn) w))) (assert (not (or (not closed) (> debt 0) (and closed (= debt 0) (not published)) (> idle 0) (> seen 0) (> parked 0) (> ready 0)))) (check-sat) (pop)
; Positive enabled-domain witnesses: arm after publication, publish with parked,
; withdraw ready, and physical settlement with observers outstanding.
(push) (assert enabled) (assert (= op 4)) (assert published) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (> parked 0)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 8)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 1)) (assert (> (+ idle seen parked) 0)) (check-sat) (pop)
; Negative controls: early publish, missing notification, missing arm recheck,
; observer withdrawal refund, duplicate delivery count.
(push) (assert closed) (assert (> debt 0)) (assert (not (good debt closed true idle seen 0 (+ ready parked) delivered withdrawn))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 2)) (assert (> parked 0)) (assert (not (good nd nc np ni ns parked ready nv nx))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 4)) (assert published) (assert (not (good nd nc np ni ns (+ parked 1) ready nv nx))) (check-sat) (pop)
(push) (assert enabled) (assert (= op 6)) (assert (> debt 0)) (assert (distinct (- debt 1) debt)) (check-sat) (pop)
(push) (assert enabled) (assert (= op 5)) (assert (not (good nd nc np ni ns nk nr (+ nv 1) nx))) (check-sat) (pop)
