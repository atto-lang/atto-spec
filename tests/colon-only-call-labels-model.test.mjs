// HOST_ONLY bounded normalized scalar call model. Not a parser, ownership proof, or guest receipt.
import test from "node:test";
import {readFileSync} from "node:fs";
function verify(contract) {
  const check=(b,m)=>{if(!b)throw Error(m)};
  const same=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+": "+JSON.stringify(a)+" != "+JSON.stringify(b));
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function execute(formals,items,initial,mutable=true) {
    let next=0,named=false,x=initial;const slots=new Set(),plan=[],trace=[],args=Array(formals.length);
    const reject=reason=>({reject:reason,x,trace,invoked:false});
    for(const item of items){
      let slot;
      if(own(item,"label")){named=true;slot=formals.indexOf(item.label);if(slot<0)return reject("unknown_label");}
      else {if(named)return reject("positional_after_named");slot=next++;if(slot>=formals.length)return reject("too_many_arguments");}
      if(slots.has(slot))return reject("duplicate_label");
      if(!["literal","read","set","add","postinc","preinc","fail"].includes(item.op))return reject("unsupported_op");
      if(!mutable&&["set","add","postinc","preinc"].includes(item.op))return reject("immutable_place");
      slots.add(slot);plan.push(slot);
    }
    if(slots.size!==formals.length)return reject("missing_required");
    for(let i=0;i<items.length;i++){
      const item=items[i],old=x;trace.push(i);
      let value;
      switch(item.op){
        case "literal":value=item.value;break;
        case "read":value=x;break;
        case "set":x=item.value;value=x;break;
        case "add":x+=item.value;value=x;break;
        case "postinc":x++;value=old;break;
        case "preinc":x++;value=x;break;
        case "fail":return reject("runtime_failure");
      }
      args[plan[i]]=value;
    }
    return {args,x,trace,invoked:true};
  }
  check(contract.status==="TARGET_ONLY_NOT_EXECUTED","no promotion");
  check(Object.values(contract.backend_status).every(v=>v==="NOT_EXECUTED"),"no backend receipts");
  check(new Set(contract.cases.map(c=>c.id)).size===contract.cases.length,"unique IDs");
  let modeled=0,skipped=0,states=0,failures=0;
  for(const c of contract.cases){
    if(!c.items){skipped++;continue;}
    const got=execute(contract.formals,c.items,c.initial);
    if(c.reject){same([got.reject,got.x,got.trace,got.invoked],[c.reject,c.initial,[],false],c.id);}
    else {same({args:got.args,x:got.x},c.expected,c.id);same(got.trace,c.items.map((_,i)=>i),c.id+" trace");check(got.invoked,c.id+" invocation");}
    modeled++;
  }
  function permutations(xs){return xs.length===0?[[]]:xs.flatMap((x,i)=>permutations(xs.filter((_,j)=>j!==i)).map(p=>[x,...p]));}
  const ops=[{op:"literal",value:7},{op:"read"},{op:"set",value:2},{op:"add",value:-3},{op:"postinc"},{op:"preinc"}];
  function vectors(n){return n===0?[[]]:vectors(n-1).flatMap(p=>ops.map(op=>[...p,op]));}
  for(let n=1;n<=4;n++){
    const formals=Array.from({length:n},(_,i)=>"p"+i);
    for(const order of permutations(formals)){
      for(let prefix=0;prefix<=n;prefix++){
        if(order.slice(0,prefix).some((s,i)=>s!==formals[i]))continue;
        for(const vector of vectors(n))for(const initial of [-2,0,5]){
          const items=vector.map((op,i)=>i<prefix?{...op}:{...op,label:order[i]});
          // Independent closed scalar transition table, then inverse permutation.
          let x=initial;const values=[];
          for(const op of vector){
            const transitions={literal:[x,7],read:[x,x],set:[2,2],add:[x-3,x-3],postinc:[x+1,x],preinc:[x+1,x+1]};
            const [after,out]=transitions[op.op];values.push(out);x=after;
          }
          const got=execute(formals,items,initial);
          same(got,{args:formals.map(f=>values[order.indexOf(f)]),x,trace:vector.map((_,i)=>i),invoked:true},"bounded order and value");
          states++;
        }
        // Later failure must retain earlier effects, skip suffix and callee.
        for(let k=0;k<n;k++){
          const items=order.map((label,i)=>({... (i===k?{op:"fail"}:{op:"add",value:1}),...(i<prefix?{}:{label})}));
          same(execute(formals,items,5),{reject:"runtime_failure",x:5+k,trace:Array.from({length:k+1},(_,i)=>i),invoked:false},"failure prefix");
          failures++;
        }
      }
    }
  }
  const invalid=[
    [[{op:"set",value:7,label:"a"},{op:"read",label:"a"}],"duplicate_label",true],
    [[{op:"set",value:7},{op:"read",label:"a"}],"duplicate_label",true],
    [[{op:"set",value:7,label:"a"},{op:"read",label:"z"}],"unknown_label",true],
    [[{op:"set",value:7,label:"a"},{op:"read"}],"positional_after_named",true],
    [[{op:"set",value:7}],"missing_required",true],
    [[{op:"literal",value:7},{op:"read"},{op:"read"}],"too_many_arguments",true],
    [[{op:"set",value:7},{op:"read"}],"immutable_place",false],
    [[{op:"set",value:7},{op:"invalid"}],"unsupported_op",true]
  ];
  for(const [items,reject,mutable] of invalid)same(execute(["a","b"],items,5,mutable),{reject,x:5,trace:[],invoked:false},"static rejection");
  return {modeled,unmodeled:skipped,states,failurePrefixes:failures,staticRejections:invalid.length};
}
const contract=JSON.parse(readFileSync(new URL("../conformance/colon-only-runtime-labels-arrow-mutation-v1.json",import.meta.url),"utf8"));
test("bounded scalar call order and fail-closed static binding (HOST_ONLY)",()=>console.log(verify(contract)));
