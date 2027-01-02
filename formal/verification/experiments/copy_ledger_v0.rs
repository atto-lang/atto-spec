#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Abstract flat values, not transitive graph copying.
use std::collections::BTreeMap;
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Unknown, Conflict, Limit }
#[derive(Clone,Copy)]
pub enum Authority { Owner(u64), View(u64) }
struct Value { owner:u64, readers:Vec<u64>, payload:u64 }
pub struct Ledger { values:BTreeMap<u64,Value>, last:u64 }
impl Ledger {
    pub fn new()->Self{Self{values:BTreeMap::new(),last:0}}
    pub fn allocate(&mut self,owner:u64,payload:u64)->Result<u64,Error>{
        if owner==0{return Err(Error::Unknown);}
        if self.values.len()>=64{return Err(Error::Limit);}
        let id=self.last.checked_add(1).ok_or(Error::Limit)?;
        self.values.insert(id,Value{owner,readers:vec![],payload});self.last=id;Ok(id)
    }
    pub fn share(&mut self,id:u64,owner:u64)->Result<u64,Error>{
        let v=self.values.get_mut(&id).ok_or(Error::Unknown)?;
        if v.owner!=owner{return Err(Error::Unknown);}
        if v.readers.len()>=64{return Err(Error::Limit);}
        let view=self.last.checked_add(1).ok_or(Error::Limit)?;
        v.readers.push(view);self.last=view;Ok(view)
    }
    pub fn release(&mut self,id:u64,view:u64)->Result<(),Error>{
        let v=self.values.get_mut(&id).ok_or(Error::Unknown)?;
        let i=v.readers.iter().position(|x|*x==view).ok_or(Error::Unknown)?;
        v.readers.swap_remove(i);Ok(())
    }
    pub fn read(&self,id:u64,authority:Authority)->Result<u64,Error>{
        let v=self.values.get(&id).ok_or(Error::Unknown)?;
        if !match authority { Authority::Owner(a)=>a==v.owner, Authority::View(a)=>v.readers.contains(&a) } {return Err(Error::Unknown);}
        Ok(v.payload)
    }
    pub fn write(&mut self,id:u64,owner:u64,payload:u64)->Result<(),Error>{
        let v=self.values.get_mut(&id).ok_or(Error::Unknown)?;
        if v.owner!=owner{return Err(Error::Unknown);}
        if !v.readers.is_empty(){return Err(Error::Conflict);}
        v.payload=payload;Ok(())
    }
    pub fn deep_copy(&mut self,id:u64,owner:u64)->Result<u64,Error>{
        let v=self.values.get(&id).ok_or(Error::Unknown)?;
        if v.owner!=owner{return Err(Error::Unknown);}
        let payload=v.payload;self.allocate(owner,payload)
    }
    pub fn retire(&mut self,id:u64,owner:u64)->Result<(),Error>{
        let v=self.values.get(&id).ok_or(Error::Unknown)?;
        if v.owner!=owner{return Err(Error::Unknown);}
        if !v.readers.is_empty(){return Err(Error::Conflict);}
        self.values.remove(&id);Ok(())
    }
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn shared_blocks_mutation(){let mut l=Ledger::new();let a=l.allocate(100,7).unwrap();let v=l.share(a,100).unwrap();assert_eq!(l.read(a,Authority::View(v)),Ok(7));assert_eq!(l.write(a,100,8),Err(Error::Conflict));l.release(a,v).unwrap();l.write(a,100,8).unwrap();}
    #[test] fn independent_copy(){let mut l=Ledger::new();let a=l.allocate(100,7).unwrap();let b=l.deep_copy(a,100).unwrap();assert_ne!(a,b);l.write(b,100,8).unwrap();assert_eq!(l.read(a,Authority::Owner(100)),Ok(7));}
    #[test] fn retirement(){let mut l=Ledger::new();let a=l.allocate(100,7).unwrap();let v=l.share(a,100).unwrap();assert_eq!(l.retire(a,100),Err(Error::Conflict));l.release(a,v).unwrap();l.retire(a,100).unwrap();assert_eq!(l.retire(a,100),Err(Error::Unknown));}
    #[test] fn stale_view(){let mut l=Ledger::new();let a=l.allocate(100,7).unwrap();let v=l.share(a,100).unwrap();l.release(a,v).unwrap();assert_eq!(l.read(a,Authority::View(v)),Err(Error::Unknown));}
    #[test] fn wrong_owner(){let mut l=Ledger::new();let a=l.allocate(100,7).unwrap();assert_eq!(l.deep_copy(a,101),Err(Error::Unknown));assert_eq!(l.write(a,101,8),Err(Error::Unknown));}
}
