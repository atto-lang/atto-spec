#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Abstract admission model; authenticated principals are external.
use std::collections::BTreeMap;
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Domain { Trusted(u64), Tenant{vm:u64,epoch:u64} }
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Right { Read, Write }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Invalid, Denied, Limit }
#[derive(Clone,Copy)]
struct Grant { domain:Domain, object:u64, right:Right }
pub struct Ledger { epochs:BTreeMap<u64,u64>, grants:BTreeMap<u64,Grant>, last:u64 }
impl Ledger {
    pub fn new()->Self{Self{epochs:BTreeMap::new(),grants:BTreeMap::new(),last:0}}
    pub fn start(&mut self,vm:u64)->Result<Domain,Error>{
        if vm==0{return Err(Error::Invalid);}
        if !self.epochs.contains_key(&vm)&&self.epochs.len()>=64{return Err(Error::Limit);}
        let epoch=self.epochs.get(&vm).copied().unwrap_or(0).checked_add(1).ok_or(Error::Limit)?;
        self.epochs.insert(vm,epoch);
        self.grants.retain(|_,g|!matches!(g.domain,Domain::Tenant{vm:v,..} if v==vm));
        Ok(Domain::Tenant{vm,epoch})
    }
    fn live(&self,d:Domain)->bool{match d{Domain::Trusted(a)=>a!=0,Domain::Tenant{vm,epoch}=>self.epochs.get(&vm)==Some(&epoch)}}
    // Called only by trusted host policy after authenticating the grant request.
    pub fn grant(&mut self,d:Domain,object:u64,right:Right)->Result<u64,Error>{
        if !self.live(d)||object==0{return Err(Error::Invalid);}
        if self.grants.len()>=256{return Err(Error::Limit);}
        let id=self.last.checked_add(1).ok_or(Error::Limit)?;
        self.grants.insert(id,Grant{domain:d,object,right});self.last=id;Ok(id)
    }
    pub fn check(&self,d:Domain,id:u64,object:u64,right:Right)->Result<(),Error>{
        let g=self.grants.get(&id).ok_or(Error::Denied)?;
        if !self.live(d)||g.domain!=d||g.object!=object||(right==Right::Write&&g.right!=Right::Write){return Err(Error::Denied);}
        Ok(())
    }
    pub fn revoke(&mut self,id:u64)->Result<(),Error>{self.grants.remove(&id).map(|_|()).ok_or(Error::Denied)}
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn tenant_isolation(){let mut l=Ledger::new();let a=l.start(1).unwrap();let b=l.start(2).unwrap();let k=l.grant(a,7,Right::Read).unwrap();assert_eq!(l.check(b,k,7,Right::Read),Err(Error::Denied));assert_eq!(l.check(a,k,7,Right::Read),Ok(()));}
    #[test] fn restart_fences(){let mut l=Ledger::new();let a=l.start(1).unwrap();let k=l.grant(a,7,Right::Write).unwrap();let b=l.start(1).unwrap();assert_eq!(l.check(a,k,7,Right::Read),Err(Error::Denied));assert_eq!(l.check(b,k,7,Right::Read),Err(Error::Denied));}
    #[test] fn no_escalation(){let mut l=Ledger::new();let a=l.start(1).unwrap();let k=l.grant(a,7,Right::Read).unwrap();assert_eq!(l.check(a,k,7,Right::Write),Err(Error::Denied));assert_eq!(l.check(a,k,8,Right::Read),Err(Error::Denied));}
    #[test] fn trusted_outside_vm(){let mut l=Ledger::new();let a=Domain::Trusted(1);let b=l.start(1).unwrap();let k=l.grant(a,7,Right::Write).unwrap();assert_eq!(l.check(a,k,7,Right::Write),Ok(()));assert_eq!(l.check(b,k,7,Right::Read),Err(Error::Denied));}
    #[test] fn revocation(){let mut l=Ledger::new();let a=l.start(1).unwrap();let k=l.grant(a,7,Right::Read).unwrap();l.revoke(k).unwrap();assert_eq!(l.check(a,k,7,Right::Read),Err(Error::Denied));}
}
