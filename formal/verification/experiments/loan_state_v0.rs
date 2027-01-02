#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Host-only sequential model; not runtime certification.
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Mode { Read, Write }
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub struct Loan { pub id:u64, pub start:u64, pub end:u64, pub mode:Mode }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Authority, Bounds, Conflict, Unknown, Limit }
pub struct Allocation { owner:u64, generation:u64, extent:u64, loans:Vec<Loan>, last_id:u64 }
impl Allocation {
    pub fn new(owner:u64,generation:u64,extent:u64)->Result<Self,Error>{
        if owner==0 || generation==0 || extent==0 {return Err(Error::Bounds);}
        Ok(Self{owner,generation,extent,loans:Vec::new(),last_id:0})
    }
    fn auth(&self,actor:u64,generation:u64)->Result<(),Error>{
        if actor!=self.owner || generation!=self.generation {Err(Error::Authority)} else {Ok(())}
    }
    pub fn borrow(&mut self,actor:u64,generation:u64,id:u64,start:u64,len:u64,mode:Mode)->Result<(),Error>{
        self.auth(actor,generation)?;
        let end=start.checked_add(len).filter(|e|*e<=self.extent && len!=0).ok_or(Error::Bounds)?;
        if id<=self.last_id {return Err(Error::Authority);}
        if self.loans.len()>=64 {return Err(Error::Limit);}
        if self.loans.iter().any(|l|start<l.end && l.start<end && (mode==Mode::Write || l.mode==Mode::Write)){return Err(Error::Conflict);}
        self.loans.push(Loan{id,start,end,mode}); self.last_id=id; Ok(())
    }
    pub fn release(&mut self,actor:u64,generation:u64,id:u64)->Result<(),Error>{
        self.auth(actor,generation)?;
        let i=self.loans.iter().position(|l|l.id==id).ok_or(Error::Unknown)?;
        self.loans.swap_remove(i); Ok(())
    }
    // Atomic abstract transition only; no mailbox, relocation or VM semantics.
    pub fn transfer(&mut self,actor:u64,generation:u64,dest:u64)->Result<u64,Error>{
        self.auth(actor,generation)?;
        if dest==0 || dest==actor {return Err(Error::Authority);}
        if !self.loans.is_empty(){return Err(Error::Conflict);}
        let next=self.generation.checked_add(1).ok_or(Error::Limit)?;
        self.owner=dest; self.generation=next; Ok(next)
    }
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn readers_block_writer(){let mut a=Allocation::new(1,1,8).unwrap();a.borrow(1,1,1,0,4,Mode::Read).unwrap();a.borrow(1,1,2,0,4,Mode::Read).unwrap();assert_eq!(a.borrow(1,1,3,0,4,Mode::Write),Err(Error::Conflict));}
    #[test] fn disjoint_writers(){let mut a=Allocation::new(1,1,8).unwrap();a.borrow(1,1,1,0,4,Mode::Write).unwrap();a.borrow(1,1,2,4,4,Mode::Write).unwrap();}
    #[test] fn release_then_write(){let mut a=Allocation::new(1,1,8).unwrap();a.borrow(1,1,1,0,4,Mode::Read).unwrap();a.release(1,1,1).unwrap();a.borrow(1,1,2,0,4,Mode::Write).unwrap();assert_eq!(a.release(1,1,1),Err(Error::Unknown));}
    #[test] fn transfer_blocks_live_loan(){let mut a=Allocation::new(1,1,8).unwrap();a.borrow(1,1,1,0,4,Mode::Read).unwrap();assert_eq!(a.transfer(1,1,2),Err(Error::Conflict));a.release(1,1,1).unwrap();assert_eq!(a.transfer(1,1,2),Ok(2));assert_eq!(a.borrow(1,1,2,0,4,Mode::Write),Err(Error::Authority));a.borrow(2,2,2,0,4,Mode::Write).unwrap();}
    #[test] fn generation_overflow_atomic(){let mut a=Allocation::new(1,u64::MAX,8).unwrap();assert_eq!(a.transfer(1,u64::MAX,2),Err(Error::Limit));a.borrow(1,u64::MAX,1,0,4,Mode::Write).unwrap();}
    #[test] fn reused_id_rejected(){let mut a=Allocation::new(1,1,8).unwrap();a.borrow(1,1,1,0,4,Mode::Read).unwrap();a.release(1,1,1).unwrap();assert_eq!(a.borrow(1,1,1,0,4,Mode::Read),Err(Error::Authority));}
}
