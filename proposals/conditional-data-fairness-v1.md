# Candidate conditional DATA fairness model

This is a proposed verification profile, not a change to the language's
priority CONTROL contract. Nondeferrable CONTROL (including supervisor
safety notices) is not subject to this candidate quota. Such work must have
a separately established bound or the DATA guarantee is conditional on its
absence. Never delay required CONTROL merely to satisfy a DATA proof.

Let N > 0 be fixed round-robin slots, B >= 0 the optional CONTROL burst
budget, d in [0,N-1] the clockwise distance from the current cursor to a
continuously eligible DATA target, and s in [0,B] the consecutive optional
CONTROL count. Assume each counted dispatch completes, the target is
continuously eligible, and the scheduler performs a next dispatch instead
of stuttering. No wall-clock bound is asserted. Every non-target dispatch
strictly decreases the rank

    R = (B+1)*d + B-s+1

Optional CONTROL increments s. A DATA dispatch before the target advances
the cursor past the selected slot and resets s. Therefore the target is
selected within R completed dispatch decisions, at most N*(B+1), including
its selection. The bound is tight when all slots remain eligible and
optional CONTROL remains backlogged. This is weak/continuous-eligibility
service, not strong fairness for intermittently eligible tasks, per-actor
message completion, priority inversion, or distributed liveness.

The JS model enumerates finite transition cases and exact-bound traces.
The SMT file checks local unbounded integer rank components and two
negative controls. Arithmetic and scheduling implementation refinement,
turn duration, urgent CONTROL interference, and actual backend guest
tests remain NOT_EXECUTED. No proof of production policy adoption.
