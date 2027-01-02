// MODEL_ONLY: sequentially consistent, three monotonic route generations, two work slots.
// No production runtime or weak-memory refinement. Constructive drain is not fairness.
function verify(mode="good"){
 const key=s=>JSON.stringify(s), clone=s=>JSON.parse(JSON.stringify(s));
 const start={route:0,dead:0,w:[[0,-1,0],[0,-1,0]]};const seen=new Set([key(start)]),q=[start];let edges=0,denied=0;
 function step(s,op,i=0){let t=clone(s),w=t.w[i],other=t.w[1-i],p=w[0],g=w[1];switch(op){
 case "publish":if(t.route===2)return null;t.route++;break;
 case "snapshot":if(p!==0)return null;t.w[i]=[1,t.route,0];break;
 case "acquire":if(p!==1||((g!==t.route)&&mode!=="stale")||(t.dead&(1<<g)))return null;t.w[i]=[2,g,1];break;
 case "retry":if(p!==1)return null;t.w[i]=[0,-1,0];break;
 case "derive":if(p!==0||other[0]<2||other[0]===4||other[2]!==1)return null;t.w[i]=[2,other[1],1];break;
 case "suspend":if(p!==2)return null;w[0]=3;break;
 case "resume":if(p!==3)return null;w[0]=2;break;
 case "cancel":if(p!==2&&p!==3)return null;w[0]=4;if(mode==="early-cancel")w[2]=0;break;
 case "settle":if(p<2)return null;t.w[i]=[0,-1,0];break;
 case "reclaim":if(i>=t.route||(t.dead&(1<<i)))return null;if(t.w.some(x=>x[1]===i&&x[2]===1&&!(mode==="ignore-suspended"&&x[0]===3)))return null;t.dead|=1<<i;break;
 }return t}
 const events=[["publish",0],...["snapshot","acquire","retry","derive","suspend","resume","cancel","settle"].flatMap(x=>[[x,0],[x,1]]),["reclaim",0],["reclaim",1]];
 function valid(s){return !(s.dead&(1<<s.route))&&s.w.every(([p,g,pin])=>p<2?pin===0:pin===1&&!(s.dead&(1<<g)))}
 for(let k=0;k<q.length;k++){let s=q[k];for(const [op,i] of events){let t=step(s,op,i);if(!t){denied++;continue}edges++;if(!valid(t)||(op==="acquire"&&s.w[i][1]!==s.route))return {mode,violation:op,state:s,next:t};let id=key(t);if(!seen.has(id)){seen.add(id);q.push(t)}}}
 for(const s of q){let t=s;for(let i=0;i<2;i++)if(t.w[i][0]!==0)t=step(t,t.w[i][0]===1?"retry":"settle",i);for(let g=0;g<t.route;g++)if(!(t.dead&(1<<g)))t=step(t,"reclaim",g);if(!t||t.dead!==((1<<t.route)-1))throw Error("constructive drain failed")}
 return {mode,states:q.length,edges,denied,drain:q.length}
}
const results = ['good','stale','early-cancel','ignore-suspended'].map(verify);
console.log(JSON.stringify(results,null,2));
if(results[0].states!==560 || results[0].edges!==2684 || results[0].drain!==results[0].states || results.slice(1).some(r=>!r.violation)) throw Error('model or mutation regression');
