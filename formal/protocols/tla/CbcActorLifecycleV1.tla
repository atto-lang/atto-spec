---- MODULE CbcActorLifecycleV1 ----
EXTENDS Naturals, FiniteSets
CONSTANT Tickets
VARIABLES life, open, queued, running, completed, cancelled, acked
vars == <<life, open, queued, running, completed, cancelled, acked>>
Init == /\ life = "live" /\ open = TRUE
        /\ queued = {} /\ running = {} /\ completed = {}
        /\ cancelled = {} /\ acked = {}
Used == queued \cup running \cup completed \cup cancelled
Submit(t) == /\ life = "live" /\ open /\ t \in Tickets \ Used
             /\ queued' = queued \cup {t}
             /\ UNCHANGED <<life, open, running, completed, cancelled, acked>>
Start(t) == /\ life = "live" /\ t \in queued
            /\ queued' = queued \ {t} /\ running' = running \cup {t}
            /\ UNCHANGED <<life, open, completed, cancelled, acked>>
Finish(t) == /\ life = "live" /\ t \in running
             /\ running' = running \ {t} /\ completed' = completed \cup {t}
             /\ UNCHANGED <<life, open, queued, cancelled, acked>>
Cancel(t) == /\ t \in queued \cup running
             /\ queued' = queued \ {t} /\ running' = running \ {t}
             /\ cancelled' = cancelled \cup {t}
             /\ UNCHANGED <<life, open, completed, acked>>
Ack(t) == /\ t \in completed \ acked
          /\ acked' = acked \cup {t}
          /\ UNCHANGED <<life, open, queued, running, completed, cancelled>>
Close == /\ open /\ open' = FALSE
         /\ UNCHANGED <<life, queued, running, completed, cancelled, acked>>
Terminate == /\ life = "live"
             /\ life' = "terminated" /\ open' = FALSE
             /\ cancelled' = cancelled \cup queued \cup running
             /\ queued' = {} /\ running' = {}
             /\ UNCHANGED <<completed, acked>>
Next == Close \/ Terminate \/
        (\E t \in Tickets : Submit(t) \/ Start(t) \/ Finish(t) \/ Cancel(t) \/ Ack(t))
Spec == Init /\ [][Next]_vars
TypeOK == /\ life \in {"live", "terminated"} /\ open \in BOOLEAN
          /\ \A s \in {queued,running,completed,cancelled,acked} : s \subseteq Tickets
Disjoint == Cardinality(Used) =
            Cardinality(queued)+Cardinality(running)+Cardinality(completed)+Cardinality(cancelled)
Terminal == life = "terminated" => ~open /\ queued = {} /\ running = {}
AckSafety == acked \subseteq completed
Sticky == [][life = "terminated" => life' = "terminated"]_vars
ClosedSticky == [][~open => ~open']_vars
SettlementSticky == [][completed \subseteq completed' /\ cancelled \subseteq cancelled' /\ acked \subseteq acked']_vars
\* Deliberately broken transition for the negative-control configuration.
BadResurrect == /\ life = "terminated" /\ life' = "live" /\ open' = TRUE
                /\ UNCHANGED <<queued, running, completed, cancelled, acked>>
BadSpec == Init /\ [][Next \/ BadResurrect]_vars
====
