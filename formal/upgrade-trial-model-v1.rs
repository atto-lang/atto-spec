//! Trial of a hot upgrade (spec/27-actor-heaps-stacks-and-hot-upgrade.md, section 3.5).
//!
//! Tries every order of events of one actor through one upgrade: commits at `await`
//! and at the end of receives, wrong and failing migrations in both directions,
//! upgrades of the code alone, an operator's consent, a failing canary, and mail that
//! only the new version reads. At most four commits. It checks the rule, not a runtime.
//!
//!   rustc --edition=2021 --test formal/upgrade-trial-model-v1.rs -o model && ./model

use std::collections::{BTreeMap, HashSet, VecDeque};
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
enum Code { Old, New }
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
struct Data { layout: Code, bad: bool, work: u8 }
#[derive(Clone, PartialEq, Eq, Hash, Debug)]
struct S {
    code: Code, data: Option<Data>, kept: Option<Data>,
    same: bool,                       // the upgrade changed only code: both versions read both states
    since: u8, ok: u8,                // commits since the switch; commits since the last change of code
    total: u8, reported: u8, faults: u8,
    upgraded: bool, trial: bool, told: bool,
    mail: u8, mail_lost: u8, mail_reported: u8, // mail that only the new version reads
}
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
enum E { Commit, BadCommit, Crash, StartFails, Calm, UpRight, UpWrong, UpCodeOnly, NewMail,
         Back, BackWrong, BackFails, BackFailsConsent, Canary, CanaryFails, Pressure, Accept }
use E::*;
const ALL: [E; 17] = [Commit, BadCommit, Crash, StartFails, Calm, UpRight, UpWrong, UpCodeOnly, NewMail, Back, BackWrong, BackFails, BackFailsConsent, Canary, CanaryFails, Pressure, Accept];
#[derive(Clone, Copy, PartialEq)]
enum P {
    Before,  // the old state is released at the switch, as until 2027-01-01
    OneWay,  // it is kept, but dropped when the actor goes back with a conversion
    Chapter, // section 3.5
}
fn restore(s: &S) -> Option<S> {
    let kept = s.kept?;
    Some(S { code: Code::Old, data: Some(kept), kept: None, trial: false, reported: s.reported + s.since, since: 0, ok: 0, faults: 0,
             mail: 0, mail_lost: s.mail_lost + s.mail, mail_reported: s.mail_reported + s.mail, ..s.clone() })
}
fn convert(s: &S, wrong: bool, p: P) -> S {
    let data = s.data.unwrap();
    S { code: Code::Old, data: Some(Data { layout: Code::Old, bad: data.bad || wrong, ..data }), faults: 0, ok: 0,
        kept: if p == P::Chapter { s.kept } else { None }, // Chapter: sealed until the old version runs well again
        mail: 0, mail_lost: s.mail_lost + s.mail, mail_reported: s.mail_reported + s.mail, ..s.clone() }
}
// The version that runs cannot go on. Every way the conversion can turn out is tried.
fn give_up(s: &S, p: P) -> Vec<S> {
    let ended = S { data: None, ..s.clone() };
    if p == P::Before || s.kept.is_none() { return vec![ended]; }
    if s.code == Code::Old || s.since == 0 { return vec![restore(s).unwrap()]; }
    vec![convert(s, false, p), convert(s, true, p), restore(s).unwrap()] // right, wrong, failed
}
fn step(s: &S, e: E, p: P) -> Vec<S> {
    let Some(data) = s.data else { return vec![] };
    let mut n = s.clone();
    let new = s.code == Code::New;
    match e {
        Commit | BadCommit => {
            if data.bad || s.total == 4 || (e == BadCommit && !new) { return vec![]; }
            n.data = Some(Data { work: data.work + 1, bad: e == BadCommit, ..data });
            n.total += 1; n.ok += 1; n.mail = s.mail.saturating_sub(1);
            if s.trial { n.since += 1; }
        }
        Crash => { n.faults += 1; if n.faults == 4 { return give_up(s, p); } }
        StartFails => { if s.faults == 0 { return vec![]; } return give_up(s, p); }
        Calm => { if s.faults == 0 || data.bad { return vec![]; } n.faults = 0; }
        UpRight | UpWrong | UpCodeOnly => {
            if s.upgraded { return vec![]; }
            n.upgraded = true; n.trial = true; n.code = Code::New; n.since = 0; n.ok = 0; n.faults = 0; n.same = e == UpCodeOnly;
            n.data = Some(Data { layout: Code::New, bad: e == UpWrong, ..data });
            if p != P::Before { n.kept = Some(data); }
        }
        NewMail => { if !new || s.mail == 1 { return vec![]; } n.mail = 1; }
        Back | BackWrong | BackFails | BackFailsConsent | Canary | CanaryFails => {
            if !new || (s.same && !matches!(e, Back | Canary)) { return vec![]; } // nothing to convert
            let canary = matches!(e, Canary | CanaryFails);
            if canary && s.faults == 0 { return vec![]; }
            if s.mail > 0 && s.faults == 0 { return vec![]; } // a healthy version finishes its mail first
            if p != P::Before && s.since == 0 { if let Some(back) = restore(s) { return vec![back]; } }
            return match e {
                BackFails => vec![n],
                BackFailsConsent | CanaryFails => vec![if p == P::Before { n } else { restore(s).unwrap_or(n) }],
                _ => vec![convert(s, e == BackWrong, p)],
            };
        }
        Pressure => { if s.kept.is_none() { return vec![]; } n.kept = None; n.told = true; n.trial = false; }
        Accept => { if !s.trial || s.ok < 2 || s.faults > 0 { return vec![]; } n.kept = None; n.trial = false; }
    }
    vec![n]
}
fn check(from: &S, e: E, to: &S) -> Vec<&'static str> {
    let mut out = vec![];
    let back = matches!(e, Back | BackWrong | BackFails | BackFailsConsent | Canary | CanaryFails);
    if let Some(d) = to.data {
        if d.layout != to.code && !to.same { out.push("1 code runs on state of the other version"); }
        if d.work + to.reported != to.total { out.push("2 committed work is lost without a report"); }
        if back && from.trial && from.since == 0 && (d.bad || to.code == Code::New) { out.push("3 going back before any commit of the new version is not exact"); }
        if matches!(e, Back | BackWrong | BackFails) && to.reported > from.reported { out.push("5 an operator's rollback loses work without consent"); }
    } else if from.trial { out.push("4 an actor ends although its state from before the upgrade was still good"); }
    if to.mail_lost != to.mail_reported { out.push("6 mail is lost without a report"); }
    out
}
// The rules that some order of events breaks, each with the shortest such order.
fn explore(p: P) -> (usize, BTreeMap<&'static str, Vec<E>>) {
    let start = S { code: Code::Old, data: Some(Data { layout: Code::Old, bad: false, work: 0 }), kept: None, same: false, since: 0, ok: 0, total: 0, reported: 0, faults: 0, upgraded: false, trial: false, told: false, mail: 0, mail_lost: 0, mail_reported: 0 };
    let (mut seen, mut queue, mut found) = (HashSet::from([start.clone()]), VecDeque::from([(start, vec![])]), BTreeMap::new());
    while let Some((s, path)) = queue.pop_front() {
        for e in ALL { for n in step(&s, e, p) {
            let mut to: Vec<E> = path.clone(); to.push(e);
            for rule in check(&s, e, &n) { found.entry(rule).or_insert_with(|| to.clone()); }
            if seen.insert(n.clone()) { queue.push_back((n, to)); }
        } }
    }
    println!("{} states, {} rules broken", seen.len(), found.len());
    for (rule, path) in &found { println!("  {rule}: {path:?}"); }
    (seen.len(), found)
}
fn broken(p: P) -> Vec<char> { explore(p).1.keys().map(|rule| rule.chars().next().unwrap()).collect() }

#[test]
fn the_chapter_breaks_no_rule() {
    let (states, found) = explore(P::Chapter);
    assert!(found.is_empty());
    assert_eq!(states, 5883, "the model explores another space than it was reviewed with");
}
#[test]
fn releasing_the_old_state_at_the_switch_is_not_enough() { assert_eq!(broken(P::Before), ['3', '4']); }
#[test]
fn dropping_it_on_the_way_back_is_not_enough() { assert_eq!(broken(P::OneWay), ['4']); }
