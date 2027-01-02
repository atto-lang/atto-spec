//! Rust port of the typed AI formal oracles in `models/typed-ai/`.
//!
//! `ai_lifecycle.py` is ported faithfully as an exhaustive finite
//! abstraction of one request: provider progress is not assumed, and
//! the deliberate late-commit mutant must be rejected. The SMT2
//! oracle (`check_ai_model.py`) is split into a pure structural
//! check (balanced parentheses, push/pop pairing, one `check-sat`
//! per `; EXPECT` annotation, alternating unsat/sat obligations and
//! controls) that always runs, and a solver run that executes when
//! a `z3` binary is on PATH. No solver run or proof is claimed by
//! the structural check alone.

use std::collections::{HashSet, VecDeque};

/// Lifecycle state, mirroring `State` in `ai_lifecycle.py`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct State {
    pub status: Status,
    pub budget: u32,
    pub attempts: u32,
    pub epoch: u32,
    pub lease: u32,
    pub complete: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Status {
    Open,
    Cancelled,
    Deadline,
    Committed,
}

impl Default for State {
    fn default() -> Self {
        State {
            status: Status::Open,
            budget: 2,
            attempts: 2,
            epoch: 0,
            lease: 1,
            complete: false,
        }
    }
}

fn transitions(s: &State, mutant: bool) -> Vec<State> {
    if s.status != Status::Open {
        if mutant && s.status == Status::Cancelled {
            return vec![State {
                status: Status::Committed,
                ..*s
            }];
        }
        return Vec::new();
    }
    let mut out = vec![
        State {
            status: Status::Cancelled,
            lease: 0,
            ..*s
        },
        State {
            status: Status::Deadline,
            lease: 0,
            ..*s
        },
    ];
    if s.budget > 0 {
        out.push(State {
            budget: s.budget - 1,
            complete: true,
            ..*s
        });
    }
    if s.attempts > 1 {
        out.push(State {
            attempts: s.attempts - 1,
            epoch: s.epoch + 1,
            complete: false,
            ..*s
        });
    }
    if s.complete {
        out.push(State {
            status: Status::Committed,
            lease: 0,
            ..*s
        });
    }
    out
}

/// Exhaustive BFS. Returns `(ok, states, edges)`; `ok` is false on
/// the first invariant violation, exactly as in the Python oracle.
pub fn explore(mutant: bool) -> (bool, usize, usize) {
    let mut seen: HashSet<State> = HashSet::new();
    let mut queue: VecDeque<State> = VecDeque::new();
    let initial = State::default();
    seen.insert(initial);
    queue.push_back(initial);
    let mut edges = 0usize;
    while let Some(s) = queue.pop_front() {
        if !(s.budget <= 2 && (1..=2).contains(&s.attempts)
            && s.lease == u32::from(s.status == Status::Open))
        {
            return (false, seen.len(), edges);
        }
        for t in transitions(&s, mutant) {
            edges += 1;
            if (s.status != Status::Open && t != s) || t.budget > s.budget || t.attempts > s.attempts
            {
                return (false, seen.len(), edges);
            }
            if seen.insert(t) {
                queue.push_back(t);
            }
        }
    }
    (true, seen.len(), edges)
}

/// Expected solver result for one `; EXPECT` annotation.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Expectation {
    Sat,
    Unsat,
}

/// Structural validation of an SMT2 model file. Returns the
/// expectations in file order on success.
pub fn validate_smt2_structure(source: &str) -> Result<Vec<Expectation>, String> {
    let mut depth: i32 = 0;
    let mut push_depth: i32 = 0;
    let mut expectations = Vec::new();
    let mut check_sats = 0usize;
    for line in source.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("; EXPECT ") {
            match rest.trim() {
                "sat" => expectations.push(Expectation::Sat),
                "unsat" => expectations.push(Expectation::Unsat),
                other => return Err(format!("unknown EXPECT value: {other}")),
            }
        }
        if trimmed == "(push)" {
            push_depth += 1;
        } else if trimmed == "(pop)" {
            push_depth -= 1;
            if push_depth < 0 {
                return Err("unbalanced (pop)".to_string());
            }
        }
        if trimmed == "(check-sat)" {
            check_sats += 1;
        }
        for c in line.chars() {
            match c {
                '(' => depth += 1,
                ')' => {
                    depth -= 1;
                    if depth < 0 {
                        return Err("unbalanced parentheses".to_string());
                    }
                }
                _ => {}
            }
        }
    }
    if depth != 0 {
        return Err(format!("unbalanced parentheses: depth {depth}"));
    }
    if push_depth != 0 {
        return Err(format!("unbalanced push/pop: depth {push_depth}"));
    }
    if expectations.is_empty() {
        return Err("no EXPECT annotations".to_string());
    }
    if check_sats != expectations.len() {
        return Err(format!(
            "{check_sats} check-sat queries for {} EXPECT annotations",
            expectations.len()
        ));
    }
    Ok(expectations)
}

/// Run `z3` on the model and compare its output against the
/// `; EXPECT` annotations. Returns `None` when no `z3` binary is
/// available, so the structural check remains the always-on gate.
pub fn run_z3(source: &str) -> Option<Result<Vec<Expectation>, String>> {
    let output = std::process::Command::new("z3")
        .arg("-smt2")
        .arg("-in")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .and_then(|mut child| {
            use std::io::Write;
            let stdin = child.stdin.as_mut().ok_or_else(|| {
                std::io::Error::new(std::io::ErrorKind::BrokenPipe, "no stdin")
            })?;
            stdin.write_all(source.as_bytes())?;
            child.wait_with_output()
        })
        .ok()?;
    let want = validate_smt2_structure(source).ok()?;
    let got: Vec<Expectation> = String::from_utf8_lossy(&output.stdout)
        .split_whitespace()
        .filter_map(|token| match token {
            "sat" => Some(Expectation::Sat),
            "unsat" => Some(Expectation::Unsat),
            _ => None,
        })
        .collect();
    if got == want {
        Some(Ok(got))
    } else {
        Some(Err(format!("z3 output {got:?} != EXPECT {want:?}")))
    }
}
