// Bounded abstract oracle and gcd cancellation; no compiler or fixed-width implementation proof.
function checkRational(){
  const MIN=-128n,MAX=127n,abs=x=>x<0n?-x:x,gcd=(a,b)=>{a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b]}return a};
  const fits=x=>x>=MIN&&x<=MAX;
  // Positive rational scale n/d; exact signed conversion. Abstract 8-bit result.
  const oracle=(x,n,d)=>{const p=x*n;if(p%d!==0n)return "inexact";const y=p/d;return fits(y)?String(y):"range"};
  function reduced(x,n,d,m){
    if(m==="early-product-range"&&!fits(x*n))return "range";
    const g=gcd(n,d);n/=g;d/=g;
    const h=gcd(x,d);x/=h;d/=h;
    if(d!==1n&&m!=="truncate")return "inexact";
    const y=x*n/d;
    if(m==="wrap")return String(BigInt.asIntN(8,y));
    if(m==="reject-min"&&y===MIN)return "range";
    return fits(y)?String(y):"range";
  }
  let cases=0,exact=0,inexact=0,range=0,roundTrips=0,scaledRatios=0;
  const mutants={};const modes=["early-product-range","truncate","wrap","reject-min"];
  for(let x=MIN;x<=MAX;x++)for(let n=1n;n<=24n;n++)for(let d=1n;d<=24n;d++){
    const e=oracle(x,n,d),a=reduced(x,n,d);cases++;
    if(e!==a)throw Error(`mismatch ${x} ${n} ${d}: ${e} ${a}`);
    if(e==="inexact")inexact++;else if(e==="range")range++;else{
      exact++;if(reduced(BigInt(e),d,n)!==String(x))throw Error("inverse");roundTrips++;
    }
    if(reduced(x,n*3n,d*3n)!==e)throw Error("ratio normalization");scaledRatios++;
    for(const m of modes)if(!mutants[m]){const v=reduced(x,n,d,m);if(v!==e)mutants[m]={x:String(x),n:String(n),d:String(d),expected:e,observed:v}}
  }
  if(Object.keys(mutants).length!==modes.length)throw Error("undetected mutant");
  // i64 edge oracle with arbitrary-precision intermediates.
  const lo=-(1n<<63n),hi=(1n<<63n)-1n;
  function edge(x,n,d){
    const p=x*n;if(p%d!==0n)return "inexact";const y=p/d;return y<lo||y>hi?"range":String(y);
  }
  const vectors=[
    [lo,2n,2n,String(lo)],[hi,2n,2n,String(hi)],[lo,1n,2n,String(lo/2n)],
    [hi,1n,2n,"inexact"],[lo,2n,1n,"range"],[hi,2n,1n,"range"],
    [0n,1n<<255n,3n,"0"],[-1n,1n,3n,"inexact"],
    [hi,1n<<255n,1n<<255n,String(hi)],[lo,1n<<255n,1n<<255n,String(lo)]
  ];
  for(const [x,n,d,e] of vectors)if(edge(x,n,d)!==e)throw Error("edge");
  return {scope:"MODEL_ONLY_EXACT_RATIONAL",cases,exact,inexact,range,roundTrips,scaledRatios,edgeVectors:vectors.length,mutants};
}
console.log(JSON.stringify(checkRational()));
