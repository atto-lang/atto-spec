//! HOST_MODEL_ONLY. Reference model for turns of several cycles, section 9 of
//! `proposals/clocked-hardware-actors-v1.md`. It checks the proposed cycle rules
//! against the sequential actor. It is not compiler or RTL evidence.
//!
//! ```text
//! rustc --edition=2021 -D warnings verification/multi-cycle-hardware-turn-v1.rs -o model
//! ./model            check everything
//! ./model --trace    print the proposal's trace
//! ```
//!
//! The actor is the proposal's Accumulator. Its addition is split in two: the
//! first cycle adds the low halves and keeps the result in `partial`, and the
//! last cycle adds the high halves. Both read the state and the oldest message,
//! so the model fails if either changes during a turn.
//!
//! The search visits every state the model can reach, paired with the
//! sequential actor, and tries every input there. So it covers input sequences
//! of any length, for the small sizes it is given.

use std::collections::{HashMap, HashSet};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Bug {
    None,
    TakeMailFirst,
    WriteStateFirst,
    IgnoreReplySlot,
    ReserveSlotLast,
    KeepStepOnReset,
    RunWhileFaulted,
    RestartAbortsTurn,
    FinishEarly,
    AcceptWhenFull,
    PartialFromNewest,
    CommitFailedTurn,
    TakeExtraCycle,
}

const BUGS: [Bug; 12] = [
    Bug::TakeMailFirst,
    Bug::WriteStateFirst,
    Bug::IgnoreReplySlot,
    Bug::ReserveSlotLast,
    Bug::KeepStepOnReset,
    Bug::RunWhileFaulted,
    Bug::RestartAbortsTurn,
    Bug::FinishEarly,
    Bug::AcceptWhenFull,
    Bug::PartialFromNewest,
    Bug::CommitFailedTurn,
    Bug::TakeExtraCycle,
];

#[derive(Clone, Copy)]
struct Config {
    capacity: usize,
    cycles: u32,
    bits: u32,
}

/// `None` is a failed turn.
type Reply = Option<u32>;

#[derive(Clone, PartialEq, Eq, Hash, Debug, Default)]
struct State {
    mail: Vec<u32>,
    total: u32,
    reply: Option<Reply>,
    faulted: bool,
    /// Cycles of the running turn already done. Zero when no turn is running.
    step: u32,
    partial: u32,
}

#[derive(Clone, Copy, Default)]
struct Input {
    rst: bool,
    message: Option<u32>,
    out_ready: bool,
    restart: bool,
}

#[derive(PartialEq, Debug)]
struct Output {
    in_ready: bool,
    out: Option<Reply>,
    fault: bool,
}

struct Edge {
    out: Output,
    began: bool,
    ended: bool,
}

/// Ports depend on registers and `rst` only.
fn output(s: &State, rst: bool, c: Config, bug: Bug) -> Output {
    Output {
        in_ready: !rst && (bug == Bug::AcceptWhenFull || s.mail.len() < c.capacity),
        out: if rst { None } else { s.reply },
        fault: !rst && s.faulted,
    }
}

fn step(s: &State, i: Input, c: Config, bug: Bug) -> (State, Edge) {
    let out = output(s, i.rst, c, bug);
    if i.rst {
        let step = if bug == Bug::KeepStepOnReset { s.step } else { 0 };
        let next = State {
            step,
            ..State::default()
        };
        return (
            next,
            Edge {
                out,
                began: false,
                ended: false,
            },
        );
    }
    let mut n = s.clone();
    if out.out.is_some() && i.out_ready {
        n.reply = None;
    }
    let slot_free = n.reply.is_none();
    let began = s.step == 0
        && !s.mail.is_empty()
        && (!s.faulted || bug == Bug::RunWhileFaulted)
        && (slot_free || matches!(bug, Bug::IgnoreReplySlot | Bug::ReserveSlotLast));
    let mut ended = false;
    if began || s.step > 0 {
        let half = c.bits / 2;
        let low = (1 << half) - 1;
        let amount = s.mail.first().copied().unwrap_or(0);
        if began {
            let source = match bug {
                Bug::PartialFromNewest => *s.mail.last().unwrap(),
                _ => amount,
            };
            n.partial = (s.total & low) + (source & low);
            if bug == Bug::TakeMailFirst {
                n.mail.remove(0);
            }
            if bug == Bug::WriteStateFirst {
                n.total = (s.total & !low) | (n.partial & low);
            }
        }
        let length = match bug {
            Bug::FinishEarly if amount == 0 => 1,
            Bug::TakeExtraCycle => c.cycles + 1,
            _ => c.cycles,
        };
        ended = s.step + 1 >= length && (bug != Bug::ReserveSlotLast || slot_free);
        n.step = if ended { 0 } else { (s.step + 1).min(length - 1) };
        if ended {
            let high = (s.total >> half) + (amount >> half) + (n.partial >> half);
            let sum = (high << half) | (n.partial & low);
            n.partial = 0;
            let ok = sum >> c.bits == 0;
            if ok || bug == Bug::CommitFailedTurn {
                n.total = sum & ((1 << c.bits) - 1);
            }
            n.reply = Some(ok.then_some(sum));
            n.faulted |= !ok;
            if bug != Bug::TakeMailFirst {
                n.mail.remove(0);
            }
        }
    }
    if s.faulted && i.restart {
        n.faulted = false;
    }
    if i.restart && bug == Bug::RestartAbortsTurn {
        n.step = 0;
    }
    if let (Some(m), true) = (i.message, out.in_ready) {
        n.mail.push(m);
    }
    (n, Edge { out, began, ended })
}

/// The sequential actor, and how long its running turn has taken.
#[derive(Clone, PartialEq, Eq, Hash, Default)]
struct Spec {
    pending: Vec<u32>,
    total: u32,
    reply: Option<Reply>,
    faulted: bool,
    age: u32,
}

fn ensure(ok: bool, message: &'static str) -> Result<(), &'static str> {
    if ok {
        Ok(())
    } else {
        Err(message)
    }
}

fn check(s: &State, spec: &Spec, i: Input, c: Config, bug: Bug) -> Result<(State, Spec), &'static str> {
    let (next, edge) = step(s, i, c, bug);
    if i.rst {
        ensure(next == State::default(), "P7 reset state")?;
        ensure(
            edge.out
                == Output {
                    in_ready: false,
                    out: None,
                    fault: false,
                },
            "P7 output in reset",
        )?;
        return Ok((next, Spec::default()));
    }
    let mut w = spec.clone();
    let slot_free = w.reply.is_none() || i.out_ready;
    let may_begin = w.age == 0 && !w.pending.is_empty() && !w.faulted && slot_free;
    ensure(!(edge.began && spec.faulted), "P5 turn ran while faulted")?;
    ensure(edge.began == may_begin, "P11 turn began at the wrong time")?;
    if i.out_ready {
        w.reply = None;
    }
    if w.age > 0 || edge.began {
        w.age += 1;
    }
    ensure(edge.ended == (w.age == c.cycles), "P11 turn length")?;
    if i.restart {
        w.faulted = false;
    }
    if edge.ended {
        w.age = 0;
        let sum = w.total + w.pending.remove(0);
        let ok = sum >> c.bits == 0;
        if ok {
            w.total = sum;
        } else {
            w.faulted = true;
        }
        ensure(w.reply.is_none(), "P2 reply overwritten")?;
        w.reply = Some(ok.then_some(sum));
    }
    if let (Some(m), true) = (i.message, edge.out.in_ready) {
        w.pending.push(m);
    }
    // These hold after every edge, so nothing outside the actor can see a turn
    // before its last edge (P12).
    ensure(next.mail.len() <= c.capacity, "P4 capacity")?;
    ensure(next.mail == w.pending, "P1/P4/P12 mailbox")?;
    ensure(next.total == w.total, "P3/P12 state")?;
    ensure(next.reply == w.reply, "P2/P6/P12 reply")?;
    ensure(next.faulted == w.faulted, "P5/P12 fault")?;
    Ok((next, w))
}

fn explore(c: Config, bug: Bug) -> Result<(usize, usize), &'static str> {
    let start = (State::default(), Spec::default());
    let mut seen = HashSet::from([start.clone()]);
    let mut work = vec![start];
    let mut edges = 0;
    while let Some((s, spec)) = work.pop() {
        for message in (0..1 << c.bits).map(Some).chain([None]) {
            for flags in 0..8 {
                let i = Input {
                    rst: flags & 1 > 0,
                    message,
                    out_ready: flags & 2 > 0,
                    restart: flags & 4 > 0,
                };
                let pair = check(&s, &spec, i, c, bug)?;
                edges += 1;
                if seen.insert(pair.clone()) {
                    work.push(pair);
                }
            }
        }
    }
    Ok((seen.len(), edges))
}

/// Section 5 as it stands, where a turn is one edge. Written out separately so
/// that `cycles: 1` can be compared with it.
fn single_edge(s: &State, i: Input, c: Config) -> State {
    if i.rst {
        return State::default();
    }
    let mut n = s.clone();
    if i.out_ready {
        n.reply = None;
    }
    if !s.mail.is_empty() && !s.faulted && n.reply.is_none() {
        let sum = s.total + n.mail.remove(0);
        if sum < 1 << c.bits {
            n.total = sum;
            n.reply = Some(Some(sum));
        } else {
            n.reply = Some(None);
            n.faulted = true;
        }
    }
    if s.faulted && i.restart {
        n.faulted = false;
    }
    if let (Some(m), true) = (i.message, s.mail.len() < c.capacity) {
        n.mail.push(m);
    }
    n
}

fn same_as_single_edge(c: Config) -> usize {
    let mut seen = HashSet::from([State::default()]);
    let mut work = vec![State::default()];
    while let Some(s) = work.pop() {
        for message in (0..1 << c.bits).map(Some).chain([None]) {
            for flags in 0..8 {
                let i = Input {
                    rst: flags & 1 > 0,
                    message,
                    out_ready: flags & 2 > 0,
                    restart: flags & 4 > 0,
                };
                let next = step(&s, i, c, Bug::None).0;
                assert_eq!(next, single_edge(&s, i, c), "one cycle differs from section 5");
                if seen.insert(next.clone()) {
                    work.push(next);
                }
            }
        }
    }
    seen.len()
}

/// Edges from offering a message to taking its reply, and edges between
/// replies, when nothing stalls.
fn pace(c: Config) -> (usize, usize) {
    let mut s = State::default();
    let mut taken = vec![];
    for edge in 0..200 {
        let i = Input {
            message: Some(0),
            out_ready: true,
            ..Input::default()
        };
        let (next, e) = step(&s, i, c, Bug::None);
        if e.out.out.is_some() {
            taken.push(edge);
        }
        s = next;
    }
    let gaps: HashSet<_> = taken.windows(2).map(|w| w[1] - w[0]).collect();
    assert_eq!(gaps.len(), 1, "uneven pace");
    (taken[0], taken[1] - taken[0])
}

/// One pipeline stage without data: queued messages, full output slot, faulted,
/// cycles of the running turn done.
type Stage = (usize, bool, bool, u32);

/// The most cycles two stages need to empty once input stops, with the output
/// taken and every `restart` high. Each turn may emit, emit nothing or fail.
fn drain(capacity: usize, cycles: [u32; 2]) -> usize {
    fn longest(
        s: [Stage; 2],
        capacity: usize,
        cycles: [u32; 2],
        memo: &mut HashMap<[Stage; 2], Option<usize>>,
    ) -> usize {
        if s.iter().all(|&(q, full, faulted, _)| q == 0 && !full && !faulted) {
            return 0;
        }
        match memo.get(&s) {
            Some(Some(known)) => return *known,
            Some(None) => panic!("the pipeline can run for ever without emptying"),
            None => memo.insert(s, None),
        };
        let room = [s[1].0 < capacity, true];
        let moved = s[0].1 && room[0];
        // The possible next states of one stage.
        let after = |k: usize| -> Vec<Stage> {
            let (q, full, faulted, done) = s[k];
            let arrives = usize::from(k == 1 && moved);
            let full_after = full && !room[k];
            let runs = done > 0 || (q > 0 && !faulted && !full_after);
            if !runs {
                vec![(q + arrives, full_after, false, 0)]
            } else if done + 1 < cycles[k] {
                vec![(q + arrives, full_after, false, done + 1)]
            } else {
                let q = q + arrives - 1;
                vec![(q, true, false, 0), (q, false, false, 0), (q, false, true, 0)]
            }
        };
        let mut most = 0;
        for a in after(0) {
            for b in after(1) {
                assert!(a.0 <= capacity && b.0 <= capacity);
                most = most.max(1 + longest([a, b], capacity, cycles, memo));
            }
        }
        memo.insert(s, Some(most));
        most
    }
    let stages = |cycles: u32| {
        let mut all: Vec<Stage> = vec![];
        for q in 0..=capacity {
            for (full, faulted) in [(false, false), (false, true), (true, false), (true, true)] {
                all.push((q, full, faulted, 0));
            }
            if q > 0 {
                all.extend((1..cycles).map(|done| (q, false, false, done)));
            }
        }
        all
    };
    let mut memo = HashMap::new();
    let mut most = 0;
    for a in stages(cycles[0]) {
        for b in stages(cycles[1]) {
            most = most.max(longest([a, b], capacity, cycles, &mut memo));
        }
    }
    most
}

fn print_trace() {
    let c = Config {
        capacity: 2,
        cycles: 3,
        bits: 8,
    };
    let messages = [Some(200), Some(100), None, None, None, None, None, None, None, None];
    println!(
        "| Cycle | in_valid / amount | in_ready | queued | turn cycle | total | out_valid | reply | fault | restart |"
    );
    println!("|---|---|---|---|---|---|---|---|---|---|");
    let mut s = State::default();
    for (cycle, message) in messages.into_iter().enumerate() {
        let i = Input {
            rst: false,
            message,
            out_ready: true,
            restart: cycle == 8,
        };
        let (next, e) = step(&s, i, c, Bug::None);
        let turn = if e.began || s.step > 0 {
            format!("{} of {}", s.step + 1, c.cycles)
        } else {
            "-".into()
        };
        let reply = match e.out.out {
            None => "-".into(),
            Some(None) => "error".into(),
            Some(Some(value)) => value.to_string(),
        };
        println!(
            "| {cycle} | {} | {} | {} | {turn} | {} | {} | {reply} | {} | {} |",
            message.map_or("-".into(), |m| m.to_string()),
            e.out.in_ready as u8,
            s.mail.len(),
            s.total,
            e.out.out.is_some() as u8,
            e.out.fault as u8,
            i.restart as u8,
        );
        s = next;
    }
}

fn main() {
    if std::env::args().any(|a| a == "--trace") {
        return print_trace();
    }
    let sizes: Vec<Config> = (1..=3)
        .flat_map(|capacity| {
            (1..=4).map(move |cycles| Config {
                capacity,
                cycles,
                bits: 2,
            })
        })
        .collect();
    let (mut states, mut edges) = (0, 0);
    for &c in &sizes {
        let (s, e) =
            explore(c, Bug::None).unwrap_or_else(|m| panic!("{m} at capacity {} and {} cycles", c.capacity, c.cycles));
        states += s;
        edges += e;
        let (latency, period) = pace(c);
        assert_eq!(latency, c.cycles as usize + 1);
        assert_eq!(period, c.cycles as usize + usize::from(c.capacity == 1));
        if c.cycles == 1 {
            same_as_single_edge(c);
        }
    }
    for bug in BUGS {
        let caught = sizes.iter().find_map(|&c| explore(c, bug).err().map(|m| (m, c)));
        let (message, c) = caught.unwrap_or_else(|| panic!("mutant survived: {bug:?}"));
        println!(
            "mutant caught: {bug:?} ({message}; capacity {}, cycles {})",
            c.capacity, c.cycles
        );
    }
    // P10 for two stages: with `n` the longer turn, the pipeline empties within
    // this many cycles, and it can take that long.
    let mut pairs = 0;
    for capacity in 1..=3 {
        for n in 1..=4 {
            let limit = (2 * capacity + 1) * n as usize + 2 * capacity + 2;
            assert_eq!(drain(capacity, [n, n]), limit, "P10 limit is not reached");
            for other in 1..=n {
                assert!(
                    drain(capacity, [n, other]) <= limit && drain(capacity, [other, n]) <= limit,
                    "P10 limit"
                );
                pairs += 1;
            }
        }
    }
    assert_eq!((drain(1, [1, 1]), drain(2, [1, 1])), (7, 11), "section 8's P10 bounds");
    println!("P10 limit holds for {pairs} pairs of turn lengths");
    println!(
        "HOST_MODEL_ONLY PASS: {} sizes, {states} reachable states, {edges} edges, {} mutants caught",
        sizes.len(),
        BUGS.len()
    );
}
