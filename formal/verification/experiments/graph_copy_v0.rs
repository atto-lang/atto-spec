#![forbid(unsafe_code)]
// AI-assisted OpenAI ChatGPT. Closed graph model; external aliases are excluded by assumption.
#[derive(Clone,Debug,PartialEq,Eq)]
pub struct Node { pub payload:u64, pub edges:Vec<usize> }
#[derive(Debug,PartialEq,Eq)]
pub enum Error { Invalid, Limit, Authority, Shared }
pub struct Graph { owner:u64, generation:u64, nodes:Vec<Node>, readers:usize }
impl Graph {
    pub fn new(owner:u64,nodes:Vec<Node>)->Result<Self,Error>{
        if owner==0 || nodes.is_empty() || nodes.len()>64{return Err(Error::Invalid);}
        if nodes.iter().any(|n|n.edges.len()>64 || n.edges.iter().any(|&e|e>=nodes.len())){return Err(Error::Invalid);}
        Ok(Self{owner,generation:1,nodes,readers:0})
    }
    fn auth(&self,owner:u64,generation:u64)->Result<(),Error>{
        if owner!=self.owner || generation!=self.generation{Err(Error::Authority)}else{Ok(())}
    }
    pub fn share(&mut self,owner:u64,generation:u64)->Result<(),Error>{
        self.auth(owner,generation)?;
        if self.readers>=64{return Err(Error::Limit);}
        self.readers+=1;Ok(())
    }
    // Abstract reader count; unique view capabilities are not modeled here.
    pub fn release(&mut self,owner:u64,generation:u64)->Result<(),Error>{
        self.auth(owner,generation)?;
        self.readers=self.readers.checked_sub(1).ok_or(Error::Invalid)?;Ok(())
    }
    pub fn deep_copy(&self,owner:u64,generation:u64)->Result<Self,Error>{
        self.auth(owner,generation)?;
        Self::new(owner,self.nodes.clone())
    }
    pub fn write(&mut self,owner:u64,generation:u64,node:usize,payload:u64)->Result<(),Error>{
        self.auth(owner,generation)?;
        if self.readers!=0{return Err(Error::Shared);}
        self.nodes.get_mut(node).ok_or(Error::Invalid)?.payload=payload;Ok(())
    }
    pub fn transfer(&mut self,owner:u64,generation:u64,dest:u64)->Result<u64,Error>{
        self.auth(owner,generation)?;
        if dest==0 || dest==owner{return Err(Error::Invalid);}
        if self.readers!=0{return Err(Error::Shared);}
        let next=self.generation.checked_add(1).ok_or(Error::Limit)?;
        self.owner=dest;self.generation=next;Ok(next)
    }
}
#[cfg(test)] mod tests {
    use super::*;
    fn graph()->Graph{Graph::new(1,vec![Node{payload:7,edges:vec![1,1]},Node{payload:8,edges:vec![0]}]).unwrap()}
    #[test] fn cyclic_copy(){let a=graph();let mut b=a.deep_copy(1,1).unwrap();assert_eq!(a.nodes,b.nodes);b.write(1,1,1,99).unwrap();assert_eq!(a.nodes[1].payload,8);assert_eq!(b.nodes[0].edges,vec![1,1]);}
    #[test] fn invalid_edge(){assert!(matches!(Graph::new(1,vec![Node{payload:0,edges:vec![1]}]),Err(Error::Invalid)));}
    #[test] fn readers_block_graph_mutation(){let mut a=graph();a.share(1,1).unwrap();assert_eq!(a.write(1,1,0,9),Err(Error::Shared));assert_eq!(a.transfer(1,1,2),Err(Error::Shared));a.release(1,1).unwrap();a.write(1,1,0,9).unwrap();}
    #[test] fn transfer_revokes_old_authority(){let mut a=graph();assert_eq!(a.transfer(1,1,2),Ok(2));assert_eq!(a.write(1,1,0,9),Err(Error::Authority));a.write(2,2,0,9).unwrap();}
    #[test] fn copy_with_readers(){let mut a=graph();a.share(1,1).unwrap();let mut b=a.deep_copy(1,1).unwrap();b.write(1,1,0,99).unwrap();assert_eq!(a.nodes[0].payload,7);}
}
