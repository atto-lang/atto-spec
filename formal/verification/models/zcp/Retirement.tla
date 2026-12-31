---- MODULE Retirement ----
EXTENDS Naturals, FiniteSets
CONSTANTS Ops, MaxGen
VARIABLES gen, phase
vars == <<gen, phase>>
Init == /\ gen = 0 /\ phase = [o \in Ops |-> "Unused"]
Submit(o) == /\ phase[o] = "Unused"
             /\ phase' = [phase EXCEPT ![o] = "Pending"]
             /\ UNCHANGED gen
Cancel(o) == /\ phase[o] = "Pending"
             /\ phase' = [phase EXCEPT ![o] = "Cancelled"]
             /\ UNCHANGED gen
Retire(o,g) == /\ g = gen
               /\ phase[o] \in {"Pending","Cancelled","Retired"}
               /\ phase' = [phase EXCEPT ![o] = "Retired"]
               /\ UNCHANGED gen
Safe == \A o \in Ops: phase[o] \in {"Unused","Retired"}
Recycle == /\ Safe /\ gen < MaxGen
           /\ gen' = gen + 1
           /\ phase' = [o \in Ops |-> "Unused"]
Next == (\E o \in Ops: Submit(o) \/ Cancel(o) \/ (\E g \in 0..MaxGen: Retire(o,g))) \/ Recycle
Spec == Init /\ [][Next]_vars
TypeOK == /\ gen \in 0..MaxGen
          /\ phase \in [Ops -> {"Unused","Pending","Cancelled","Retired"}]
RecycleSafety == [][gen' # gen => Safe]_vars
====
