#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Host-only finite model, not compiler MIR certification.
#[path = "rup_kernel_v0.rs"]
mod rup;
#[derive(Debug, PartialEq, Eq)]
pub enum Error { Domain, Proof(rup::Error) }
/// Two nonempty half-open ranges in one modeled allocation of at most 64 bytes.
/// Reconstruct a one-hot counterexample CNF: at least one overlapping byte exists.
/// Each byte variable is forbidden unless it belongs to both ranges.
/// No pointer arithmetic, allocation identity, lifetime or source mapping is proved.
pub fn verify_disjoint(size: u8, a: (u8,u8), b: (u8,u8), proof: &[Vec<i32>]) -> Result<(),Error> {
    if size == 0 || size > 64 || a.0 >= a.1 || b.0 >= b.1 || a.1 > size || b.1 > size {
        return Err(Error::Domain);
    }
    let mut cnf = vec![(1..=i32::from(size)).collect::<Vec<_>>()];
    for i in 0..size {
        if !(a.0 <= i && i < a.1 && b.0 <= i && i < b.1) {
            cnf.push(vec![-(i32::from(i)+1)]);
        }
    }
    rup::verify(usize::from(size), &cnf, proof, 100000).map_err(Error::Proof)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn adjacent() { assert_eq!(verify_disjoint(8,(0,4),(4,8),&[vec![]]),Ok(())); }
    #[test] fn overlap() { assert_eq!(verify_disjoint(8,(0,5),(4,8),&[vec![]]),Err(Error::Proof(rup::Error::NotRup))); }
    #[test] fn invalid() { assert_eq!(verify_disjoint(8,(0,9),(4,8),&[vec![]]),Err(Error::Domain)); }
    #[test] fn exhaustive_ranges() {
        for a in 0..8 { for ae in a+1..=8 { for b in 0..8 { for be in b+1..=8 {
            assert_eq!(verify_disjoint(8,(a,ae),(b,be),&[vec![]]).is_ok(), ae<=b || be<=a);
        }}}}
    }
}
