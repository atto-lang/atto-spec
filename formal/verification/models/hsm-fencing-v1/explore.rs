//! Two independent contenders read and attempt to install a migrated image.
//! BFS produces a shortest violating schedule in this finite model.
use std::collections::{HashSet, VecDeque};
#[derive(Clone, Copy, Debug, Hash, Eq, PartialEq)]
struct Store {
    epoch: u8,
    seq: u8,
    live: [bool; 2],
    old_seq: u8,
    prepared: [Option<u8>; 2],
    leaf: u8,
}
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum Step {
    Prepare(usize),
    Install(usize),
    OldWrite,
    Crash(usize),
    NewWrite(usize),
}
use Step::*;
fn step(mut s: Store, e: Step, fenced: bool) -> Option<Store> {
    match e {
        Prepare(i) if s.epoch == 0 => s.prepared[i] = Some(s.seq),
        Install(i)
            if s.prepared[i].is_some()
                && (!fenced || (s.epoch == 0 && s.prepared[i] == Some(s.seq))) =>
        {
            s.seq = s.prepared[i].take()?;
            s.epoch = 1;
            s.live[i] = true;
            s.leaf = 2
        }
        OldWrite if (s.epoch == 0 || !fenced) && s.seq < 3 => {
            s.seq += 1;
            s.old_seq += 1
        }
        NewWrite(i) if s.live[i] && s.seq < 3 => s.seq += 1,
        Crash(i) => {
            s.prepared[i] = None;
            s.live[i] = false
        }
        _ => return None,
    }
    Some(s)
}
fn explore(fenced: bool) -> Result<usize, Vec<Step>> {
    let start = Store {
        epoch: 0,
        seq: 0,
        old_seq: 0,
        live: [false; 2],
        prepared: [None; 2],
        leaf: 99,
    };
    let mut seen = HashSet::from([start]);
    let mut queue = VecDeque::from([(start, vec![])]);
    while let Some((s, path)) = queue.pop_front() {
        for event in [
            Prepare(0),
            Prepare(1),
            Install(0),
            Install(1),
            Crash(0),
            Crash(1),
            OldWrite,
            NewWrite(0),
            NewWrite(1),
        ] {
            if let Some(n) = step(s, event, fenced) {
                let mut trace = path.clone();
                trace.push(event);
                if n.live == [true, true]
                    || n.seq < s.seq
                    || n.epoch < s.epoch
                    || n.old_seq > s.old_seq && s.epoch > 0
                    || n.leaf != if n.epoch == 0 { 99 } else { 2 }
                {
                    return Err(trace);
                }
                if seen.insert(n) {
                    queue.push_back((n, trace))
                }
            }
        }
    }
    Ok(seen.len())
}
#[test]
fn fenced_closure() {
    let count = explore(true).unwrap();
    println!("reachable {count}");
    assert!(count > 20)
}
#[test]
fn missing_fence_is_detected() {
    let trace = explore(false).unwrap_err();
    println!("witness {trace:?}");
    assert_eq!(trace.len(), 3)
}
#[test]
fn two_winners_require_broken_cas() {
    for (fenced, accepted) in [(true, false), (false, true)] {
        let mut s = Store {
            epoch: 0,
            seq: 0,
            old_seq: 0,
            live: [false; 2],
            prepared: [None; 2],
            leaf: 99,
        };
        for e in [Prepare(0), Prepare(1), Install(0)] {
            s = step(s, e, fenced).unwrap()
        }
        assert_eq!(step(s, Install(1), fenced).is_some(), accepted)
    }
}
