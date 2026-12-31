use atto_typed_ai_formal::{explore, run_z3, validate_smt2_structure, Expectation};
use std::path::PathBuf;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .expect("repo root")
}

#[test]
fn lifecycle_explores_28_states_and_28_edges() {
    assert_eq!(explore(false), (true, 28, 28));
}

#[test]
fn lifecycle_mutant_is_rejected() {
    assert!(!explore(true).0);
}

#[test]
fn smt2_structure_has_16_unsat_and_16_sat() {
    let source = std::fs::read_to_string(
        repo_root().join("models/typed-ai/ai-inference-v2.smt2"),
    )
    .expect("smt2 model");
    let expectations = validate_smt2_structure(&source).expect("structure");
    assert_eq!(expectations.len(), 32);
    assert_eq!(
        expectations.iter().filter(|e| **e == Expectation::Unsat).count(),
        16
    );
    assert_eq!(
        expectations.iter().filter(|e| **e == Expectation::Sat).count(),
        16
    );
    // Obligations and their guard-removal controls alternate.
    for (i, expectation) in expectations.iter().enumerate() {
        assert_eq!(
            *expectation,
            if i % 2 == 0 { Expectation::Unsat } else { Expectation::Sat },
            "expectation {i}"
        );
    }
}

#[test]
fn smt2_structure_rejects_bad_files() {
    assert!(validate_smt2_structure("(push)\n; EXPECT sat\n(check-sat)\n").is_err());
    assert!(validate_smt2_structure("; EXPECT sat\n").is_err());
    assert!(validate_smt2_structure("; EXPECT maybe\n(check-sat)\n").is_err());
    assert!(validate_smt2_structure("((\n; EXPECT sat\n(check-sat)\n").is_err());
}

#[test]
fn z3_agrees_with_expectations_when_available() {
    let source = std::fs::read_to_string(
        repo_root().join("models/typed-ai/ai-inference-v2.smt2"),
    )
    .expect("smt2 model");
    if let Some(result) = run_z3(&source) {
        result.expect("z3 output must match EXPECT annotations");
    }
}

#[test]
fn obligations_table_covers_ai_f01_through_ai_f36() {
    let docs = std::fs::read_to_string(
        repo_root().join("docs/TYPED_AI_INFERENCE_OBLIGATIONS_V1.md"),
    )
    .expect("obligations doc");
    for id in 1..=36 {
        assert!(
            docs.contains(&format!("AI-F{id:02}")),
            "missing obligation AI-F{id:02}"
        );
    }
}
