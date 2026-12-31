#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Finite correlated-path model only.
#[path="rup_kernel_v0.rs"] mod rup;
#[derive(Clone,Copy,Debug)]
pub struct Region { pub allocation:u64, pub generation:u64, pub start:u64, pub len:u64, pub extent:u64 }
#[derive(Clone,Copy,Debug)]
pub struct Path { pub a:Region, pub b:Region }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Domain, Proof(rup::Error) }
fn end(r:Region)->Result<u64,Error>{
    if r.allocation==0 || r.generation==0 || r.len==0 {return Err(Error::Domain);}
    r.start.checked_add(r.len).filter(|e| *e<=r.extent).ok_or(Error::Domain)
}
/// Each path is a correlated pair, not independent endpoint choices.
/// Caller must separately establish completeness and live provenance.
/// Reject inconsistent metadata for the same allocation identity.
pub fn verify_paths(paths:&[Path],proof:&[Vec<i32>])->Result<(),Error>{
    if paths.is_empty() || paths.len()>64 {return Err(Error::Domain);}
    let mut cnf=vec![(1..=paths.len() as i32).collect::<Vec<_>>()];
    for (i,p) in paths.iter().enumerate(){
        let ae=end(p.a)?; let be=end(p.b)?;
        let same=p.a.allocation==p.b.allocation;
        if same && (p.a.generation!=p.b.generation || p.a.extent!=p.b.extent){return Err(Error::Domain);}
        if !same || ae<=p.b.start || be<=p.a.start {cnf.push(vec![-((i+1) as i32)]);}
    }
    rup::verify(paths.len(),&cnf,proof,100000).map_err(Error::Proof)
}
#[cfg(test)] mod tests{
    use super::*;
    fn r(id:u64,start:u64,len:u64)->Region{Region{allocation:id,generation:1,start,len,extent:16}}
    #[test] fn correlated(){assert_eq!(verify_paths(&[Path{a:r(1,0,4),b:r(1,4,4)},Path{a:r(1,4,4),b:r(1,0,4)}],&[vec![]]),Ok(()));}
    #[test] fn one_bad_path(){assert_eq!(verify_paths(&[Path{a:r(1,0,4),b:r(1,4,4)},Path{a:r(1,4,4),b:r(1,4,4)}],&[vec![]]),Err(Error::Proof(rup::Error::NotRup)));}
    #[test] fn overflow(){assert_eq!(verify_paths(&[Path{a:r(1,u64::MAX,2),b:r(2,0,4)}],&[vec![]]),Err(Error::Domain));}
    #[test] fn stale_generation(){let mut b=r(1,4,4);b.generation=2;assert_eq!(verify_paths(&[Path{a:r(1,0,4),b}],&[vec![]]),Err(Error::Domain));}
    #[test] fn distinct_allocations(){assert_eq!(verify_paths(&[Path{a:r(1,0,4),b:r(2,0,4)}],&[vec![]]),Ok(()));}
    #[test] fn empty_paths(){assert_eq!(verify_paths(&[],&[vec![]]),Err(Error::Domain));}
}
