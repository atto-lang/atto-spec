// HOST_ONLY bounded two-scope/three-identity admission model.
// Abstracts branded identity; no WeakSet implementation, guest, scheduler,
// unbounded generation, fairness, memory-order or allocation-failure proof.
function explore(mutant=""){
  // Two distinct scopes, at most three admitted identities, no slot reuse.
  // Receipt identity is scope-specific; root sealing is distinct from cancel.
  const initial={seal:[false,false],cancel:[false,false],leases:[],pending:[0,0]};
  const stack=[initial],seen=new Set([JSON.stringify(initial)]);let edges=0,denials=0;
  const req=(b,m)=>{if(!b)throw Error(m)};
  while(stack.length){
    const s=stack.pop();
    for(let scope=0;scope<2;scope++){
      req(s.pending[scope]===s.leases.filter(l=>l.owner===scope&&l.phase!==2).length,"scope debt mismatch");
      const drained=s.seal[scope]&&(s.pending[scope]===0||(mutant==="early_drain"&&!s.leases.some(l=>l.owner===scope&&l.phase===0)));
      req(!drained||!s.leases.some(l=>l.owner===scope&&l.phase!==2),"drain before physical retirement");
    }
    const add=f=>{const t=JSON.parse(JSON.stringify(s));f(t);edges++;const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);stack.push(t);}};
    for(let scope=0;scope<2;scope++){
      if(!s.seal[scope])add(t=>{t.seal[scope]=true;});
      if(!s.cancel[scope]&&(!s.seal[scope]||s.pending[scope]))add(t=>{t.seal[scope]=true;t.cancel[scope]=true;});
      for(let parent=-1;parent<=s.leases.length;parent++){
        const l=s.leases[parent];
        const expected=!s.cancel[scope]&&s.pending[scope]<2&&(parent===-1?!s.seal[scope]:!!l&&l.owner===scope&&l.phase===0);
        const actual=(!s.cancel[scope]||mutant==="cancel_admission")&&(s.pending[scope]<2||mutant==="quota")&&(parent===-1?(!s.seal[scope]||mutant==="sealed_root"):!!l&&(l.owner===scope||mutant==="foreign")&&(l.phase===0||mutant==="retired_parent"));
        req(expected===actual,"incorrect parent or root admission");
        if(!actual){denials++;continue;}
        if(s.leases.length<3)add(t=>{t.leases.push({owner:scope,phase:0});t.pending[scope]++;});
      }
    }
    for(let i=0;i<s.leases.length;i++){
      const l=s.leases[i];if(l.phase===0)add(t=>{t.leases[i].phase=1;});
      if(l.phase===1)add(t=>{t.leases[i].phase=2;t.pending[l.owner]--;});
    }
  }
  return {states:seen.size,edges,denials};
}
function run(){const baseline=explore();const rejected=["early_drain","cancel_admission","quota","sealed_root","foreign","retired_parent"].map(m=>{try{explore(m)}catch(e){return {mutation:m,reason:e.message}}throw Error("mutation survived "+m)});return {baseline,rejected};}
console.log(JSON.stringify(run(),null,2));
