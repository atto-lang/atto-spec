#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Sequential abstract custody, not runtime authentication.
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Custody { Actor(u64), Mailbox{sender:u64,receiver:u64,ticket:u64}, Recovery(u64) }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Authority, Busy, Invalid, Exhausted }
pub struct Transfer { custody:Custody, epoch:u64 }
impl Transfer {
    pub fn new(actor:u64)->Result<Self,Error>{
        if actor==0{return Err(Error::Invalid);}
        Ok(Self{custody:Custody::Actor(actor),epoch:1})
    }
    pub fn state(&self)->(Custody,u64){(self.custody,self.epoch)}
    pub fn enqueue(&mut self,sender:u64,epoch:u64,receiver:u64,has_loans:bool,capacity:bool)->Result<u64,Error>{
        if self.custody!=Custody::Actor(sender)||self.epoch!=epoch{return Err(Error::Authority);}
        if receiver==0||receiver==sender{return Err(Error::Invalid);}
        if has_loans||!capacity{return Err(Error::Busy);}
        let ticket=self.epoch.checked_add(1).ok_or(Error::Exhausted)?;
        self.custody=Custody::Mailbox{sender,receiver,ticket};self.epoch=ticket;Ok(ticket)
    }
    pub fn deliver(&mut self,receiver:u64,ticket:u64)->Result<u64,Error>{
        match self.custody{
            Custody::Mailbox{receiver:r,ticket:t,..} if r==receiver&&t==ticket=>{},
            _=>return Err(Error::Authority)
        }
        let next=self.epoch.checked_add(1).ok_or(Error::Exhausted)?;
        self.custody=Custody::Actor(receiver);self.epoch=next;Ok(next)
    }
    // Trusted supervisor transition; authorization is outside this model.
    pub fn recover(&mut self,ticket:u64,supervisor:u64)->Result<u64,Error>{
        if supervisor==0{return Err(Error::Invalid);}
        match self.custody{Custody::Mailbox{ticket:t,..} if t==ticket=>{},_=>return Err(Error::Authority)}
        let next=self.epoch.checked_add(1).ok_or(Error::Exhausted)?;
        self.custody=Custody::Recovery(supervisor);self.epoch=next;Ok(next)
    }
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn delivery_once(){let mut t=Transfer::new(1).unwrap();let k=t.enqueue(1,1,2,false,true).unwrap();assert_eq!(t.deliver(2,k),Ok(3));assert_eq!(t.deliver(2,k),Err(Error::Authority));}
    #[test] fn enqueue_failure_atomic(){let mut t=Transfer::new(1).unwrap();assert_eq!(t.enqueue(1,1,2,false,false),Err(Error::Busy));assert_eq!(t.state(),(Custody::Actor(1),1));}
    #[test] fn live_loans(){let mut t=Transfer::new(1).unwrap();assert_eq!(t.enqueue(1,1,2,true,true),Err(Error::Busy));}
    #[test] fn wrong_receiver(){let mut t=Transfer::new(1).unwrap();let k=t.enqueue(1,1,2,false,true).unwrap();assert_eq!(t.deliver(3,k),Err(Error::Authority));assert_eq!(t.deliver(2,k),Ok(3));}
    #[test] fn recovery_fences_delivery(){let mut t=Transfer::new(1).unwrap();let k=t.enqueue(1,1,2,false,true).unwrap();assert_eq!(t.recover(k,9),Ok(3));assert_eq!(t.deliver(2,k),Err(Error::Authority));assert_eq!(t.state(),(Custody::Recovery(9),3));}
    #[test] fn stale_sender(){let mut t=Transfer::new(1).unwrap();let k=t.enqueue(1,1,2,false,true).unwrap();t.deliver(2,k).unwrap();assert_eq!(t.enqueue(1,1,3,false,true),Err(Error::Authority));}
}
