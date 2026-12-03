// HOST MODEL ONLY. Finite already-typed descriptors and ordered arms, not compiler/guest/ownership evidence.
function verifyDirectPatternArms(){
  const need=(b,m)=>{if(!b)throw Error(m)};
  const S=[["str","hi"],["str","foo"],["str","other"],["int",5],["foo",0],["some",7],["none",0],["some",0]];
  const P=[["value","str","foo"],["type","int"],["interface","Foo"]];
  // Independent truth table indexed by arm kind then subject.
  const truth=[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,1,0,1],[0,0,0,0,0,0,1,0],[1,1,1,1,1,1,1,1]];
  const arms=Array.from({length:7},(_,k)=>[false,true].map(g=>({k,g}))).flat();
  const lists=[[]];
  for(let n=1;n<=3;n++)for(const prior of lists.filter(x=>x.length===n-1))for(const a of arms)lists.push([...prior,a]);
  const testDescriptor=(p,s)=>p[0]==="value"?s[0]===p[1]&&s[1]===p[2]:p[0]==="type"?s[0]===p[1]:p[0]==="interface"?p[1]==="Foo"&&s[0]==="foo":false;
  function execute(get,as,mut=""){
    const events=[];const s=get();let result=null, error=null;
    for(let i=0;i<as.length;i++){
      const a=as[i];events.push("reach:"+i);
      let match=false, capture=null;
      if(a.k>=1&&a.k<=3||a.k===7){
        events.push("index:"+i);if(mut==="double-index")events.push("index:"+i);
        const j=a.k===7?P.length:a.k-1;
        if(j>=P.length){if(mut==="bounds-mismatch")continue;error="bounds";break;}
        events.push("descriptor:"+i);match=testDescriptor(P[j],s);
      }else if(a.k===0)match=s[0]==="str"&&s[1]==="hi";
      else if(a.k===4){match=s[0]==="some";if(match)capture=s[1];}
      else if(a.k===5)match=s[0]==="none";
      else if(a.k===6)match=true;
      if(match||mut==="guard-on-mismatch"){
        events.push("guard:"+i);
        if(match&&(a.g||mut==="ignore-guard")){events.push("body:"+i);result={i,capture};if(mut!=="no-short-circuit")break;}
      }
    }
    return {events,result,error};
  }
  function expected(as,j){
    const events=[];let result=null,error=null;
    for(let i=0;i<as.length;i++){
      const {k,g}=as[i];events.push("reach:"+i);
      if(k===7){events.push("index:"+i);error="bounds";break;}
      if(k>=1&&k<=3)events.push("index:"+i,"descriptor:"+i);
      if(!truth[k][j])continue;
      events.push("guard:"+i);if(!g)continue;
      events.push("body:"+i);result={i,capture:k===4?S[j][1]:null};break;
    }
    return {events,result,error};
  }
  let cases=0;const mutantNames=["double-index","guard-on-mismatch","ignore-guard","no-short-circuit","bounds-mismatch"];const mutants=mutantNames.map(()=>0);
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const withBounds=[...lists,...arms.flatMap(a=>[[{k:7,g:true},a],[a,{k:7,g:true}]]),[{k:7,g:true}]];
  for(const as of withBounds)for(let j=0;j<S.length;j++){
    let reads=0;const actual=execute(()=>{reads++;return S[j]},as);const want=expected(as,j);
    need(reads===1&&eq(actual,want),"ordered trace mismatch");cases++;
    mutantNames.forEach((m,i)=>{if(!eq(execute(()=>S[j],as,m),want))mutants[i]++});
  }
  need(mutants.every(n=>n>0),"undetected mutant");
  return {subjects:S.length,armSequences:withBounds.length,cases,mutants:Object.fromEntries(mutantNames.map((m,i)=>[m,mutants[i]]))};
}
console.log(JSON.stringify(verifyDirectPatternArms()));
