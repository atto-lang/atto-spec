------------------------- MODULE JoinRetirement -------------------------
EXTENDS Naturals
CONSTANT N
B == 1..N
VARIABLES live, cleaning, retired, stopped, visible
vars == <<live, cleaning, retired, stopped, visible>>
Init == /\ live = B /\ cleaning = {} /\ retired = {}
        /\ stopped = FALSE /\ visible = FALSE
Stop == /\ ~stopped /\ ~visible
        /\ stopped' = TRUE
        /\ UNCHANGED <<live, cleaning, retired, visible>>
Begin(i) == /\ i \in live
            /\ live' = live \ {i}
            /\ cleaning' = cleaning \cup {i}
            /\ UNCHANGED <<retired, stopped, visible>>
Ack(i) == /\ i \in cleaning
          /\ cleaning' = cleaning \ {i}
          /\ retired' = retired \cup {i}
          /\ UNCHANGED <<live, stopped, visible>>
Publish == /\ live = {} /\ cleaning = {}
           /\ visible' = TRUE
           /\ UNCHANGED <<live, cleaning, retired, stopped>>
Next == Stop \/ Publish \/ (\E i \in B : Begin(i) \/ Ack(i))
Spec == Init /\ [][Next]_vars
Partition == /\ live \cup cleaning \cup retired = B
             /\ live \cap cleaning = {} /\ live \cap retired = {}
             /\ cleaning \cap retired = {}
Safe == visible => retired = B
=========================================================================
