// Host-only finite conversion model; no compiled guest or compiler proof.
function admit(op, c, mutant="none") {
  const local = c.sameActor && c.sameDomain;
  const readable = c.from !== "tag";
  const mutableOwner = c.from === "iso" || c.from === "trn" || c.from === "ref";
  const closed = c.complete && c.noMutableAlias && c.noLoan;
  if (!c.live) return false;
  switch(op) {
    case "box": return c.to === "box" && readable && (local || mutant === "remote-box");
    case "tag": return c.to === "tag" && local;
    case "freeze": return c.to === "val" && mutableOwner && (c.from !== "ref" || mutant === "ref-freeze") && local && c.consumes && (closed || mutant === "unchecked-freeze");
    case "share": return c.to === "val" && (c.from === "val" || mutant === "box-share") && c.complete && c.noMutableAlias && c.boundaryProof;
    case "transfer": return c.to === "iso" && c.from === "iso" && closed && c.boundaryProof && (c.consumes || mutant === "copy-iso");
    default: return false;
  }
}

function violated(op,c){
  if(!c.live)return true;
  if(op==="box")return c.to!=="box"||c.from==="tag"||!c.sameActor||!c.sameDomain;
  if(op==="tag")return c.to!=="tag"||!c.sameActor||!c.sameDomain;
  if(op==="freeze")return c.to!=="val"||!["iso","trn"].includes(c.from)||!c.consumes||!c.complete||!c.noMutableAlias||!c.noLoan||!c.sameActor||!c.sameDomain;
  if(op==="share")return c.from!=="val"||c.to!=="val"||!c.complete||!c.noMutableAlias||!c.boundaryProof;
  if(op==="transfer")return c.from!=="iso"||c.to!=="iso"||!c.consumes||!c.complete||!c.noMutableAlias||!c.noLoan||!c.boundaryProof;
  return true;
}

function run() {
  const kinds=["iso","val","ref","box","trn","tag"];
  const ops=["box","tag","freeze","share","transfer"];
  const flags=["sameActor","sameDomain","live","complete","noMutableAlias","noLoan","consumes","boundaryProof"];
  const mutants=["remote-box","ref-freeze","unchecked-freeze","box-share","copy-iso"];
  const controls=Object.fromEntries(mutants.map(x=>[x,0]));
  const accepted=Object.fromEntries(ops.map(x=>[x,0]));
  let cases=0, forbidden=0;
  for(const op of ops)for(const from of kinds)for(const to of kinds)for(let mask=0;mask<256;mask++){
    const c={from,to};
    flags.forEach((f,i)=>{c[f]=Boolean(mask&(1<<i));});
    cases++;
    if(admit(op,c)){if(violated(op,c))throw Error("unsafe transition");accepted[op]++;}
    else forbidden++;
    for(const m of mutants)if(admit(op,c,m)&&violated(op,c))controls[m]++;
  }
  if(Object.values(controls).some(n=>n===0)||Object.values(accepted).some(n=>n===0))throw Error("vacuous control");
  return {cases,accepted,forbidden,controls};
}

console.log(JSON.stringify(run()));
