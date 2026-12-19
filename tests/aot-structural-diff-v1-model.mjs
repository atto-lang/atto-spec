// Finite host model only; not compiler/guest/AOT evidence.
function verify() {
  const assert=(ok,msg)=>{if(!ok)throw new Error(msg)};
  const pop=(m,n)=>Array.from({length:n},(_,i)=>i).filter(i=>(m&(1n<<BigInt(i)))!==0n);
  const eq=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  let combinations=0, additions=0;
  for(let n=0;n<=6;n++){
    const size=1<<n;
    for(let schema=0;schema<3**n;schema++){
      let k=schema; const declared=[],required=[];
      for(let i=0;i<n;i++){const digit=k%3;k=Math.floor(k/3);if(digit!==0)declared.push(i);if(digit===2)required.push(i);}
      const mask=xs=>xs.reduce((m,i)=>m|(1n<<BigInt(i)),0n);
      const d=mask(declared),r=mask(required);
      for(let p=0;p<size;p++){
        const present=pop(BigInt(p),n);
        const m=r&~BigInt(p),o=(d&~r)&~BigInt(p),e=BigInt(p)&~d;
        assert(eq(pop(m,n),required.filter(i=>!present.includes(i))),"missing");
        assert(eq(pop(o,n),declared.filter(i=>!required.includes(i)&&!present.includes(i))),"optional");
        assert(eq(pop(e,n),present.filter(i=>!declared.includes(i))),"extra");
        assert((m&o)===0n&&(m&BigInt(p))===0n&&(m&~r)===0n,"disjoint/subset");
        for(let i=0;i<n;i++){const next=r&~(BigInt(p)|(1n<<BigInt(i)));assert((next&~m)===0n,"monotonicity");additions++;}
        combinations++;
      }
    }
  }
  let boundaries=0;
  for(const n of [0,1,63,64,65,127,128,129]){
    const required=Array.from({length:n},(_,i)=>i).filter(i=>i%3!==0);
    const present=Array.from({length:n},(_,i)=>i).filter(i=>i%5!==0);
    const words=Math.ceil(n/64),r=Array(words).fill(0n),p=Array(words).fill(0n);
    for(const i of required)r[Math.floor(i/64)]|=1n<<BigInt(i%64);
    for(const i of present)p[Math.floor(i/64)]|=1n<<BigInt(i%64);
    const missing=r.flatMap((w,j)=>pop(w&~p[j],Math.min(64,n-j*64)).map(i=>i+j*64));
    assert(eq(missing,required.filter(i=>!present.includes(i))),"multiword boundary");
    boundaries++;
  }
  return {combinations,additions,boundaries};
}
console.log(JSON.stringify(verify()));
