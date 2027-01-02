#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Abstract field tokens, not actual destructor execution.
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
enum Field { Empty, Live(u64), Retired }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Bounds, State, Duplicate, Limit }
pub struct Object { fields: Vec<Field>, closed:bool }
impl Object {
    pub fn new(n:usize)->Result<Self,Error>{
        if n==0 || n>64{return Err(Error::Limit);}
        Ok(Self{fields:vec![Field::Empty;n],closed:false})
    }
    pub fn init(&mut self,i:usize,token:u64)->Result<(),Error>{
        if self.closed || token==0{return Err(Error::State);}
        if self.fields.contains(&Field::Live(token)){return Err(Error::Duplicate);}
        let f=self.fields.get_mut(i).ok_or(Error::Bounds)?;
        if *f!=Field::Empty{return Err(Error::State);}
        *f=Field::Live(token);Ok(())
    }
    pub fn move_field(&mut self,i:usize,dst:&mut Self,j:usize)->Result<(),Error>{
        if self.closed || dst.closed{return Err(Error::State);}
        let token=match self.fields.get(i).ok_or(Error::Bounds)?{Field::Live(t)=>*t,_=>return Err(Error::State)};
        dst.init(j,token)?;
        self.fields[i]=Field::Empty;Ok(())
    }
    // Returns retirement obligations once; caller must prove actual cleanup.
    pub fn retire(&mut self)->Result<Vec<u64>,Error>{
        if self.closed{return Err(Error::State);}
        let mut out=Vec::new();
        for f in self.fields.iter_mut().rev(){
            if let Field::Live(t)=*f{out.push(t);}
            *f=Field::Retired;
        }
        self.closed=true;Ok(out)
    }
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn partial_move(){let mut a=Object::new(2).unwrap();let mut b=Object::new(1).unwrap();a.init(0,11).unwrap();a.init(1,12).unwrap();a.move_field(0,&mut b,0).unwrap();assert_eq!(a.retire(),Ok(vec![12]));assert_eq!(b.retire(),Ok(vec![11]));}
    #[test] fn failure_atomic(){let mut a=Object::new(1).unwrap();let mut b=Object::new(1).unwrap();a.init(0,11).unwrap();b.init(0,12).unwrap();assert_eq!(a.move_field(0,&mut b,0),Err(Error::State));assert_eq!(a.retire(),Ok(vec![11]));}
    #[test] fn retire_once(){let mut a=Object::new(2).unwrap();a.init(0,11).unwrap();assert_eq!(a.retire(),Ok(vec![11]));assert_eq!(a.retire(),Err(Error::State));assert_eq!(a.init(1,12),Err(Error::State));}
    #[test] fn uninitialized(){let mut a=Object::new(1).unwrap();let mut b=Object::new(1).unwrap();assert_eq!(a.move_field(0,&mut b,0),Err(Error::State));assert_eq!(a.retire(),Ok(vec![]));}
    #[test] fn duplicate_local(){let mut a=Object::new(2).unwrap();a.init(0,11).unwrap();assert_eq!(a.init(1,11),Err(Error::Duplicate));}
    #[test] fn reinitialize(){let mut a=Object::new(1).unwrap();let mut b=Object::new(1).unwrap();a.init(0,11).unwrap();a.move_field(0,&mut b,0).unwrap();a.init(0,12).unwrap();assert_eq!(a.retire(),Ok(vec![12]));}
}
