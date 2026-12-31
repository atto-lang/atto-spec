// Exhaustive comparison of observed two-frame callback trace predicates with
// independent phase-machine replay. Ordinary profile deliberately forces overlap
// in the .NET test fixture, not in general language semantics. No runtime proof.
import assert from 'node:assert/strict';
function verify(){
 const labels=["start:A","suspend:A","resume:A","finish:A","start:B","suspend:B","resume:B","finish:B"];
 function order(trace,serial){if(trace.length!==8||new Set(trace).size!==8)return false;const p=x=>trace.indexOf(x);for(const id of ["A","B"]){const a=p("start:"+id),b=p("suspend:"+id),c=p("resume:"+id),d=p("finish:"+id);if(!(a>=0&&a<b&&b<c&&c<d))return false;}if(p("suspend:A")>=p("start:B"))return false;return serial?p("finish:A")<p("start:B"):p("start:B")<p("resume:A");}
 function replay(trace,serial){let phases=[0,0],overlap=false;const actions=["start","suspend","resume","finish"];for(const event of trace){let [op,id]=event.split(":");const i=id==="A"?0:id==="B"?1:-1;if(i<0||op!==actions[phases[i]])return false;if(i===1&&op==="start"){if(serial?phases[0]!==4:phases[0]!==2)return false;overlap=phases[0]===2;}phases[i]++;}return phases[0]===4&&phases[1]===4&&(serial?!overlap:overlap);}
 let n=0,serial=0,ordinary=0,mismatch=0,mutant={duplicate:0,truncated:0,serialOverlap:0},sample={};
 function walk(prefix,rest){if(rest.length){for(let i=0;i<rest.length;i++)walk([...prefix,rest[i]],rest.filter((_,j)=>j!==i));return;}n++;const s=order(prefix,true),o=order(prefix,false);if(s)serial++;if(o)ordinary++;if(s!==replay(prefix,true)||o!==replay(prefix,false))mismatch++;if(s||o){if(!order([...prefix,"resume:A"],s)&&!replay([...prefix,"resume:A"],s))mutant.duplicate++;if(!order(prefix.slice(0,-1),s)&&!replay(prefix.slice(0,-1),s))mutant.truncated++;}if(o&&!s)mutant.serialOverlap++;if(s)sample.serial=prefix;if(o&&!sample.ordinary)sample.ordinary=prefix;}
 walk([],labels);return {n,serial,ordinary,mismatch,mutant,sample};
}
const r=verify();assert.equal(r.n,40320);assert.equal(r.serial,1);assert.equal(r.ordinary,10);assert.equal(r.mismatch,0);assert.equal(r.mutant.duplicate,r.serial+r.ordinary);assert.equal(r.mutant.truncated,r.serial+r.ordinary);assert.equal(r.mutant.serialOverlap,r.ordinary);console.log(JSON.stringify(r));
