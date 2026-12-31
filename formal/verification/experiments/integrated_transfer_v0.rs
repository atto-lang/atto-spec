#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Closed sequential model; actor authentication is external.
#[path="loan_state_v0.rs"] mod loans;
#[path="mailbox_transfer_v0.rs"] mod mailbox;
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Loan(loans::Error), Mailbox(mailbox::Error), Invalid }
pub struct Resource {
    allocation:loans::Allocation,
    custody:mailbox::Transfer,
    actor:u64,
    generation:u64,
    live:usize,
}
impl Resource {
    pub fn new(actor:u64,extent:u64)->Result<Self,Error>{
        Ok(Self{allocation:loans::Allocation::new(actor,1,extent).map_err(Error::Loan)?,
            custody:mailbox::Transfer::new(actor).map_err(Error::Mailbox)?,actor,generation:1,live:0})
    }
    fn active(&self,actor:u64)->Result<(),Error>{
        if self.actor!=actor || self.custody.state().0!=mailbox::Custody::Actor(actor){return Err(Error::Invalid);}
        Ok(())
    }
    pub fn borrow(&mut self,actor:u64,id:u64,start:u64,len:u64,mode:loans::Mode)->Result<(),Error>{
        self.active(actor)?;
        self.allocation.borrow(actor,self.generation,id,start,len,mode).map_err(Error::Loan)?;
        self.live+=1;Ok(())
    }
    pub fn release(&mut self,actor:u64,id:u64)->Result<(),Error>{
        self.active(actor)?;
        self.allocation.release(actor,self.generation,id).map_err(Error::Loan)?;
        self.live-=1;Ok(())
    }
    pub fn enqueue(&mut self,actor:u64,receiver:u64,capacity:bool)->Result<u64,Error>{
        self.active(actor)?;
        self.custody.enqueue(actor,self.custody.state().1,receiver,self.live!=0,capacity).map_err(Error::Mailbox)
    }
    pub fn deliver(&mut self,receiver:u64,ticket:u64)->Result<(),Error>{
        // Preflight all fallible conditions before changing either component.
        if !matches!(self.custody.state(),(mailbox::Custody::Mailbox{receiver:r,ticket:t,..},e) if r==receiver && t==ticket && e<u64::MAX)
            || self.live!=0 || self.generation==u64::MAX{return Err(Error::Invalid);}
        let next=self.allocation.transfer(self.actor,self.generation,receiver).map_err(Error::Loan)?;
        self.custody.deliver(receiver,ticket).map_err(Error::Mailbox)?;
        self.actor=receiver;self.generation=next;Ok(())
    }
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn live_loan_blocks_send(){let mut r=Resource::new(1,8).unwrap();r.borrow(1,1,0,4,loans::Mode::Read).unwrap();assert_eq!(r.enqueue(1,2,true),Err(Error::Mailbox(mailbox::Error::Busy)));r.release(1,1).unwrap();assert!(r.enqueue(1,2,true).is_ok());}
    #[test] fn mailbox_blocks_access(){let mut r=Resource::new(1,8).unwrap();let t=r.enqueue(1,2,true).unwrap();assert_eq!(r.borrow(1,1,0,4,loans::Mode::Write),Err(Error::Invalid));assert_eq!(r.borrow(2,1,0,4,loans::Mode::Write),Err(Error::Invalid));r.deliver(2,t).unwrap();r.borrow(2,1,0,4,loans::Mode::Write).unwrap();}
    #[test] fn failed_delivery_preserves_custody(){let mut r=Resource::new(1,8).unwrap();let t=r.enqueue(1,2,true).unwrap();assert_eq!(r.deliver(3,t),Err(Error::Invalid));r.deliver(2,t).unwrap();assert_eq!(r.deliver(2,t),Err(Error::Invalid));}
    #[test] fn failed_enqueue_preserves_access(){let mut r=Resource::new(1,8).unwrap();assert!(r.enqueue(1,2,false).is_err());r.borrow(1,1,0,4,loans::Mode::Write).unwrap();}
}
