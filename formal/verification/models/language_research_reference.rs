// Bounded reference model, not a compiler implementation.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum State { Owned, Loaned, Pending, Transferred, Resolved }
#[derive(Clone, Copy, Debug)]
enum Op { Borrow, Return, Submit, Complete, Cancel, SendOk, SendFail, Resolve }
fn step(s: State, op: Op) -> Option<State> {
 use State::*; use Op::*;
 match (s,op) {
 (Owned,Borrow)=>Some(Loaned), (Loaned,Return)=>Some(Owned),
 (Owned,Submit)=>Some(Pending), (Pending,Complete)=>Some(Owned),
 (Pending,Cancel)=>Some(Pending), (Owned,SendOk)=>Some(Transferred),
 (Owned,SendFail)=>Some(Owned), (Owned,Resolve)=>Some(Resolved),
 _=>None
 }
}
#[test] fn cancellation_is_not_completion() {
 assert_eq!(step(State::Pending,Op::Cancel),Some(State::Pending));
 assert_eq!(step(State::Pending,Op::Resolve),None);
}
#[test] fn transfer_revokes_access() {
 for op in OPS { assert_eq!(step(State::Transferred,op),None); }
 assert_eq!(step(State::Owned,Op::SendFail),Some(State::Owned));
}
const OPS:[Op;8]=[Op::Borrow,Op::Return,Op::Submit,Op::Complete,Op::Cancel,Op::SendOk,Op::SendFail,Op::Resolve];
#[test] fn bounded_trace_safety() {
 fn walk(s:State,depth:u8) {
 if depth==0 {return}
 for op in OPS {
 if let Some(next)=step(s,op) {
 assert!(!matches!(s,State::Resolved|State::Transferred));
 if next==State::Resolved {assert_eq!(s,State::Owned);}
 if s==State::Pending && !matches!(op,Op::Complete) {assert_eq!(next,State::Pending);}
 walk(next,depth-1);
 }
 }
 }
 walk(State::Owned,10);
}
#[test] fn effect_containment() {
 fn admitted(declared:u8,callee:u8,handled:u8)->bool { (callee & !handled & !declared)==0 }
 for declared in 0..16 {for callee in 0..16 {for handled in 0..16 {
 let expected=(0..4).all(|i| callee&(1<<i)==0 || handled&(1<<i)!=0 || declared&(1<<i)!=0);
 assert_eq!(admitted(declared,callee,handled),expected);
 }}}
}
