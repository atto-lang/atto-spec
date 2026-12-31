#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Sequential host model, not compiler qualification.
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Mode { Read, Write }
#[derive(Clone,Copy)]
struct Loan { id:u64, parent:Option<u64>, start:u64, end:u64, mode:Mode }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Invalid, Conflict, Suspended, Limit }
pub struct Tree { loans:Vec<Loan>, last:u64 }
impl Tree {
    pub fn new(extent:u64,mode:Mode)->Result<Self,Error>{
        if extent==0{return Err(Error::Invalid);}
        Ok(Self{loans:vec![Loan{id:1,parent:None,start:0,end:extent,mode}],last:1})
    }
    fn get(&self,id:u64)->Result<Loan,Error>{self.loans.iter().find(|l|l.id==id).copied().ok_or(Error::Invalid)}
    pub fn access(&self,id:u64,start:u64,len:u64,mode:Mode)->Result<(),Error>{
        let l=self.get(id)?;
        let end=start.checked_add(len).ok_or(Error::Invalid)?;
        if len==0 || start<l.start || end>l.end || (mode==Mode::Write && l.mode==Mode::Read){return Err(Error::Invalid);}
        if self.loans.iter().any(|c|c.parent==Some(id)){return Err(Error::Suspended);}
        Ok(())
    }
    // Conservative whole-parent suspension; siblings may be disjoint or shared readers.
    pub fn reborrow(&mut self,parent:u64,id:u64,start:u64,len:u64,mode:Mode)->Result<(),Error>{
        let p=self.get(parent)?;
        let end=start.checked_add(len).ok_or(Error::Invalid)?;
        if id<=self.last || len==0 || start<p.start || end>p.end || (mode==Mode::Write && p.mode==Mode::Read){return Err(Error::Invalid);}
        if self.loans.len()>=64{return Err(Error::Limit);}
        if self.loans.iter().any(|c|c.parent==Some(parent) && start<c.end && c.start<end && (mode==Mode::Write || c.mode==Mode::Write)){return Err(Error::Conflict);}
        self.loans.push(Loan{id,parent:Some(parent),start,end,mode});self.last=id;Ok(())
    }
    pub fn release(&mut self,id:u64)->Result<(),Error>{
        if id==1{return Err(Error::Invalid);}
        if self.loans.iter().any(|c|c.parent==Some(id)){return Err(Error::Suspended);}
        let i=self.loans.iter().position(|l|l.id==id).ok_or(Error::Invalid)?;
        self.loans.swap_remove(i);Ok(())
    }
}
#[cfg(test)] mod tests {
    use super::*;
    #[test] fn restore(){let mut t=Tree::new(8,Mode::Write).unwrap();t.reborrow(1,2,0,4,Mode::Read).unwrap();assert_eq!(t.access(1,4,4,Mode::Write),Err(Error::Suspended));t.release(2).unwrap();assert_eq!(t.access(1,0,8,Mode::Write),Ok(()));}
    #[test] fn no_escalation(){let mut t=Tree::new(8,Mode::Read).unwrap();assert_eq!(t.reborrow(1,2,0,4,Mode::Write),Err(Error::Invalid));}
    #[test] fn siblings(){let mut t=Tree::new(8,Mode::Write).unwrap();t.reborrow(1,2,0,4,Mode::Write).unwrap();assert_eq!(t.reborrow(1,3,3,2,Mode::Read),Err(Error::Conflict));t.reborrow(1,3,4,4,Mode::Write).unwrap();}
    #[test] fn nested(){let mut t=Tree::new(8,Mode::Write).unwrap();t.reborrow(1,2,0,4,Mode::Write).unwrap();t.reborrow(2,3,1,2,Mode::Read).unwrap();assert_eq!(t.release(2),Err(Error::Suspended));t.release(3).unwrap();t.release(2).unwrap();}
    #[test] fn bounds(){let mut t=Tree::new(8,Mode::Write).unwrap();assert_eq!(t.reborrow(1,2,u64::MAX,2,Mode::Read),Err(Error::Invalid));}
    #[test] fn stale(){let mut t=Tree::new(8,Mode::Write).unwrap();t.reborrow(1,2,0,4,Mode::Read).unwrap();t.release(2).unwrap();assert_eq!(t.reborrow(1,2,0,4,Mode::Read),Err(Error::Invalid));}
}
