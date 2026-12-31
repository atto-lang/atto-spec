//! Finite host model for IIM-P04. Two writers insert conflicting rows into an empty domain.
//! Model snapshot, validate, publish as separate transitions per writer.
fn explore(
    pc: [usize; 2],
    snap: [usize; 2],
    commits: usize,
    fenced: bool,
    counts: &mut [usize; 3],
) {
    if pc == [3, 3] {
        counts[commits] += 1;
        return;
    }
    for i in 0..2 {
        let (mut p, mut s, mut c) = (pc, snap, commits);
        match p[i] {
            0 => s[i] = c,
            1 => {
                if s[i] != 0 {
                    p[i] = 3;
                    explore(p, s, c, fenced, counts);
                    continue;
                }
            }
            2 => {
                if !fenced || s[i] == c {
                    c += 1
                }
            }
            _ => continue,
        }
        p[i] += 1;
        explore(p, s, c, fenced, counts);
    }
}
#[test]
fn stale_publication_counterexample() {
    let mut guarded = [0; 3];
    let mut unchecked = [0; 3];
    explore([0; 2], [0; 2], 0, true, &mut guarded);
    explore([0; 2], [0; 2], 0, false, &mut unchecked);
    assert_eq!(guarded, [0, 20, 0]);
    assert_eq!(unchecked, [0, 2, 18]);
}
