//! Bounded model of the order in proposals/actor-release-plan-v1.md. It checks the rule, not a runtime.
//! rustc --edition=2021 -D warnings --test formal/actor-release-plan-v1.rs -o model && ./model --nocapture

const KINDS: usize = 3;
const PAIRS: usize = KINDS * KINDS; // a kind can also send to itself
const ALL: u8 = (1 << KINDS) - 1;

/// One release. For a sender S and a receiver R:
#[derive(Clone, Copy)]
struct Release {
    receiver_first: u32, // bit S * KINDS + R: the new R can read everything that the old S sends
    sender_first: u32,   // the same bit: the old R can read everything that the new S sends
    fixed: u8,           // kinds that never switch
}

impl Release {
    fn receiver_first(&self, s: usize, r: usize) -> bool {
        self.receiver_first >> (s * KINDS + r) & 1 == 1
    }
    fn sender_first(&self, s: usize, r: usize) -> bool {
        self.sender_first >> (s * KINDS + r) & 1 == 1
    }

    /// Whether no message can be unreadable while exactly the kinds in `switched` run the new version. Two actors of one kind
    /// always have the same version here, because a step switches all of them.
    fn safe(&self, switched: u8) -> bool {
        (0..PAIRS).all(|pair| {
            let (s, r) = (pair / KINDS, pair % KINDS);
            match (switched >> s & 1, switched >> r & 1) {
                (1, 0) => self.sender_first(s, r),
                (0, 1) => self.receiver_first(s, r),
                _ => true,
            }
        })
    }

    /// Whether every mixture of versions on the way forward is safe. The way back goes through the same ones.
    fn safe_steps(&self, steps: &[u8]) -> bool {
        let mut switched = 0;
        steps.iter().all(|step| {
            switched |= step;
            step & self.fixed == 0 && self.safe(switched)
        }) && switched == ALL & !self.fixed
    }

    /// `first[k]`: the kinds that must switch before k, or together with it. Closed under "before".
    fn before(&self) -> [u8; KINDS] {
        let mut first = [0u8; KINDS];
        for s in 0..KINDS {
            for r in 0..KINDS {
                if !self.receiver_first(s, r) {
                    first[r] |= 1 << s;
                }
                if !self.sender_first(s, r) {
                    first[s] |= 1 << r;
                }
            }
        }
        for _ in 0..KINDS {
            for k in 0..KINDS {
                for other in 0..KINDS {
                    if first[k] >> other & 1 == 1 {
                        first[k] |= first[other];
                    }
                }
            }
        }
        first
    }

    /// RP1 and RP4: the groups in order, or None if a kind that never switches would have to.
    fn plan(&self) -> Option<Vec<u8>> {
        let first = self.before();
        let moves = ALL & !self.fixed;
        if (0..KINDS).any(|k| moves >> k & 1 == 1 && first[k] & self.fixed != 0) {
            return None;
        }
        let mut steps = Vec::new();
        let mut done = 0u8;
        while done != moves {
            let next = (0..KINDS).find_map(|k| {
                let group = (0..KINDS).filter(|&o| o == k || first[k] >> o & 1 == 1 && first[o] >> k & 1 == 1).fold(0, |g, o| g | 1 << o);
                let waits = first[k] & !group & !done;
                ((moves & !done) >> k & 1 == 1 && waits == 0).then_some(group)
            });
            let group = next.expect("groups have no cycle among them");
            steps.push(group);
            done |= group;
        }
        Some(steps)
    }
}

/// Every way to switch `left` in steps of one or more kinds.
fn orders(left: u8) -> Vec<Vec<u8>> {
    if left == 0 {
        return vec![vec![]];
    }
    let mut all = Vec::new();
    for step in 1..=left {
        if step & !left == 0 {
            for mut rest in orders(left & !step) {
                rest.insert(0, step);
                all.push(rest);
            }
        }
    }
    all
}

fn every_release(mut check: impl FnMut(Release, &[Vec<u8>])) -> usize {
    // A kind that sends to itself is never in a mixture, so those bits change nothing. One choice of them is enough here;
    // `a_kind_that_sends_to_itself_needs_no_order` covers the others.
    let others: Vec<usize> = (0..PAIRS).filter(|pair| pair / KINDS != pair % KINDS).collect();
    let spread = |bits: u32| others.iter().enumerate().fold(0, |all, (i, pair)| all | (bits >> i & 1) << pair);
    let mut count = 0;
    for fixed in 0..=ALL {
        let orders = orders(ALL & !fixed);
        for receiver in 0..1 << others.len() {
            for sender in 0..1 << others.len() {
                check(Release { receiver_first: spread(receiver), sender_first: spread(sender), fixed }, &orders);
                count += 1;
            }
        }
    }
    count
}

#[test]
fn the_plan_is_safe_and_exists_when_any_order_is() {
    let (mut planned, mut refused) = (0, 0);
    let count = every_release(|release, orders| {
        let safe: Vec<&Vec<u8>> = orders.iter().filter(|order| release.safe_steps(order)).collect();
        match release.plan() {
            None => {
                assert!(safe.is_empty());
                refused += 1;
            }
            Some(plan) => {
                assert!(release.safe_steps(&plan));
                // No safe order has a smaller step: each group of the plan lies within one step of it.
                for order in safe {
                    assert!(plan.iter().all(|group| order.iter().any(|step| group & !step == 0)));
                }
                planned += 1;
            }
        }
    });
    println!("{count} releases, {planned} with a plan, {refused} refused");
    assert_eq!(count, 8 * 64 * 64);
    assert!(planned > 0 && refused > 0);
}

#[test]
fn a_kind_that_sends_to_itself_needs_no_order() {
    let to_itself = (0..KINDS).fold(0, |all, k| all | 1 << (k * KINDS + k));
    every_release(|release, _| {
        let other = Release { receiver_first: release.receiver_first | to_itself, sender_first: release.sender_first | to_itself, ..release };
        assert_eq!(release.plan(), other.plan());
    });
}

/// RP10: in a canary both versions of the kinds in `step` run side by side.
fn safe_canary(release: &Release, done: u8, step: u8) -> bool {
    let runs = |k: usize| -> &[bool] {
        match (step >> k & 1, done >> k & 1) {
            (1, _) => &[false, true],
            (_, 1) => &[true],
            _ => &[false],
        }
    };
    (0..PAIRS).all(|pair| {
        let (s, r) = (pair / KINDS, pair % KINDS);
        runs(s).iter().all(|&new_s| {
            runs(r).iter().all(|&new_r| match (new_s, new_r) {
                (true, false) => release.sender_first(s, r),
                (false, true) => release.receiver_first(s, r),
                _ => true,
            })
        })
    })
}

#[test]
fn a_canary_needs_both_answers_among_its_kinds_only() {
    let (mut possible, mut not) = (0, 0);
    let to_itself = 1 | 1 << (KINDS + 1) | 1 << (2 * KINDS + 2);
    every_release(|release, _| {
        for own in [0, to_itself] {
            let release = Release { receiver_first: release.receiver_first | own, sender_first: release.sender_first | own, ..release };
            let mut done = 0;
            for step in release.plan().unwrap_or_default() {
                let among = (0..PAIRS).filter(|pair| step >> (pair / KINDS) & 1 == 1 && step >> (pair % KINDS) & 1 == 1);
                let both = among.fold(true, |all, pair| all && release.receiver_first & release.sender_first & 1 << pair != 0);
                assert_eq!(safe_canary(&release, done, step), both);
                if both { possible += 1 } else { not += 1 }
                done |= step;
            }
        }
    });
    println!("{possible} steps with a canary, {not} without");
    assert!(possible > 0 && not > 0);
}

/// Each wrong planner must be caught for some release that has a safe order, or that has to be refused.
fn is_caught(name: &str, planner: impl Fn(&Release) -> Option<Vec<u8>>) {
    let mut caught = 0;
    every_release(|release, _| caught += planner(&release).is_some_and(|steps| !release.safe_steps(&steps)) as usize);
    println!("control {name}: {caught} unsafe plans");
    assert!(caught > 0);
}

#[test]
fn wrong_planners_are_caught() {
    is_caught("senders always first", |release| {
        let sends = |k: usize| (0..KINDS).any(|r| r != k && !(release.receiver_first(k, r) && release.sender_first(k, r)));
        let moves = (0..KINDS).filter(|k| release.fixed >> k & 1 == 0);
        let (senders, rest): (Vec<usize>, Vec<usize>) = moves.partition(|&k| sends(k));
        release.plan().map(|_| senders.into_iter().chain(rest).map(|k| 1 << k).collect())
    });
    is_caught("one kind at a time on a cycle", |release| {
        release.plan().map(|plan| plan.iter().flat_map(|group| (0..KINDS).filter(move |k| group >> k & 1 == 1).map(|k| 1 << k)).collect())
    });
    is_caught("kinds that cannot switch are ignored", |release| {
        let all = Release { fixed: 0, ..*release }.plan()?;
        Some(all.iter().map(|group| group & !release.fixed).filter(|group| *group != 0).collect())
    });
}
