// Independent bounded grammar/typing checker; no compiler imports.
// Run: node conformance/nested-record-fragment-model.mjs
// Scope: static ASCII identifier fields, integer witness, empty literal
// aliases, nonempty Records, comma lists. No grouping, lambdas, Entries,
// effects, quoted keys, runtime ownership or full-language claims.
const atoms=[
 ['42','Int'],['()','AutoParen'],['(.)','Unit'],['{}','AutoBrace'],
 ['[]','AutoBracket'],['.{}','Record0'],['{||}','Record0'],
 ['.()','Tuple0'],['(||)','Tuple0'],['.(.)','Tuple1'],
 ['.((.))','Tuple1'],['(| . |)','Tuple1'],['(| (.) |)','Tuple1'],
];
const forms=[
 ['(',')'],['{','}'],['.{' ,'}'],['{ |','| }'],
];
const lex=source=>{
 const result=[];let rest=source;
 while(rest.length){
  const match=/^(?:\s+|\.\(|\.\{|\|\||[A-Za-z_][A-Za-z_0-9]*|[0-9]+|[{}()[\]|.,=:])/.exec(rest);
  if(!match)return null;
  const token=match[0];rest=rest.slice(token.length);
  if(!/^\s+$/.test(token))result.push(token);
 }
 return result;
};
const matchAt=(tokens,at,pattern)=>pattern.every((t,i)=>tokens[at+i]===t);
const atomRules=atoms.map(([source,tag])=>[lex(source),tag]);
const recordRules=forms.map(([open,close])=>[lex(open),lex(close)]);
// Relational recognizer: try ALL productions and preserve all derivations.
// A unique complete derivation is required; never choose the first match.
function parseAt(tokens,at,depth=0){
 if(depth>5)return [];
 const results=[];
 for(const [pattern,tag] of atomRules)
  if(matchAt(tokens,at,pattern))results.push({end:at+pattern.length,ast:{tag}});
 for(const [open,close] of recordRules){
  if(!matchAt(tokens,at,open))continue;
  function fields(pos,prior){
   if(prior.length>=2||!/^[a-z][a-z0-9_]*$/.test(tokens[pos]??'')||
      !['=',':'].includes(tokens[pos+1]))return;
   const name=tokens[pos];
   for(const child of parseAt(tokens,pos+2,depth+1)){
    const next=[...prior,[name,child.ast]];
    if(matchAt(tokens,child.end,close))
     results.push({end:child.end+close.length,ast:{tag:'Record',fields:next}});
    if(tokens[child.end]===',')fields(child.end+1,next);
   }
  }
  fields(at+open.length,[]);
 }
 return results;
}
function parse(source){
 const tokens=lex(source);if(!tokens)return [];
 return parseAt(tokens,0).filter(x=>x.end===tokens.length).map(x=>x.ast);
}
const closedKinds=['Int','Unit','Map','Record0','Tuple0','Tuple1','Array'];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function type(ast,expected=null){
 if(ast.tag==='AutoParen')return ['Record0','Tuple0'].includes(expected)?expected:'Unit';
 if(ast.tag==='AutoBrace')return expected==='Record0'?'Record0':'Map';
 if(ast.tag==='AutoBracket')return expected==='Tuple0'?'Tuple0':'Array';
 if(ast.tag!=='Record')return ast.tag;
 const names=ast.fields.map(([name])=>name);
 if(new Set(names).size!==names.length)return null;
 const context=expected?.record??[];
 const record=[];
 for(const [name,child] of ast.fields){
  const t=type(child,context.find(([k])=>k===name)?.[1]??null);
  if(t===null)return null;
  record.push([name,t]);
 }
 record.sort(([a],[b])=>a<b?-1:a>b?1:0);
 return {record};
}
function must(condition,message){if(!condition)throw Error(message);}
const wrap=(style,name,source)=>{
 const [open,close]=forms[style];
 const sep=style===1?':':'=';
 return open+name+sep+source+close;
};
const pair=(style,a,b,reverse=false)=>{
 const [open,close]=forms[style];
 const sep=style===1?':':'=';
 const left='a'+sep+a,right='b'+sep+b;
 return open+(reverse?right+','+left:left+','+right)+close;
};
const sources=new Set(atoms.map(([s])=>s));let layer=[...sources];
for(let depth=1;depth<=3;depth++){
 layer=layer.flatMap(s=>forms.map((_,i)=>wrap(i,'child',s)));
 for(const s of layer)sources.add(s);
}
for(let i=0;i<4;i++)for(const [a] of atoms)for(const [b] of atoms){
 sources.add(pair(i,a,b));sources.add(pair(i,a,b,true));
}
let syntax=0,mutations=0,contexts=0,explicit=0,order=0;
for(const s of sources){
 const parses=parse(s);
 must(parses.length===1,'not unique: '+s);syntax++;
 // Replace the last delimiter with unmatched ']' on a Record. The
 // generated grammar contains no record production ending with ']'.
 if(parses[0].tag==='Record'){
  must(parse(s.slice(0,-1)+']').length===0,'crossed close: '+s);mutations++;
 }
}
for(const [source,tag] of atoms){
 const ast=parse(source)[0];
 for(const expected of [null,...closedKinds]){
  const inferred=type(ast,expected);contexts++;
  if(!tag.startsWith('Auto')){
   must(inferred===tag,'explicit kind changed: '+source);explicit++;
  }else{
   const predicted=tag==='AutoParen'?(['Record0','Tuple0'].includes(expected)?expected:'Unit'):
    tag==='AutoBrace'?(expected==='Record0'?'Record0':'Map'):
    expected==='Tuple0'?'Tuple0':'Array';
   must(inferred===predicted,'context judgment mismatch');
  }
 }
}
for(let i=0;i<4;i++)for(const [a] of atoms)for(const [b] of atoms){
 const x=parse(pair(i,a,b))[0],y=parse(pair(i,a,b,true))[0];
 must(equal(type(x),type(y)),'field-order shape mismatch');order++;
}
const bad=['. ()','. {}','(a=42 b=42)','{a:42 b:42}','(a={b:42))','{a:(b=42}}','(a:=42)','{a=>42}','(a=42, b=)','{a:42, b:}'];
for(const s of bad){must(parse(s).length===0,'invalid syntax accepted: '+s);mutations++;}
for(let i=0;i<4;i++){
 const s=pair(i,'42','42').replace('b'+(i===1?':':'='),'a'+(i===1?':':'='));
 const p=parse(s);
 must(p.length===1&&type(p[0])===null,'duplicate field accepted: '+s);
}
// Check recursive propagation into the selected member and non-interference
// from siblings. Independent judgment for each literal uses its source tag.
const canonicalContext={Unit:'(.)',Map:'{}',Record0:'.{}',Tuple0:'.()',Tuple1:'.(.)',Int:'42',Array:'[]'};
let recursive=0,zeroSeparation=0;
for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(const [source,tag] of atoms)for(const k of closedKinds){
 const context={record:[['child',{record:[['leaf',k]]}],['sibling','Record0']]};
 const inner=wrap(j,'leaf',source);
 const [open,close]=forms[i],sep=i===1?':':'=';
 const src=open+'child'+sep+inner+',sibling'+sep+'{}'+close;
 const ast=parse(src);
 must(ast.length===1,'recursive parse');
 const expectedLeaf=tag==='AutoParen'?(['Record0','Tuple0'].includes(k)?k:'Unit'):
  tag==='AutoBrace'?(k==='Record0'?'Record0':'Map'):
  tag==='AutoBracket'?(k==='Tuple0'?'Tuple0':'Array'):tag;
 must(equal(type(ast[0],context),{record:[['child',{record:[['leaf',expectedLeaf]]}],['sibling','Record0']]}),'recursive context mismatch '+src);
 recursive++;
}
const zero=['Unit','Map','Record0','Tuple0','Tuple1'];
for(const a of zero)for(const b of zero){
 must(equal(type(parse(canonicalContext[a])[0]),type(parse(canonicalContext[b])[0]))===(a===b),'zero kind collision');zeroSeparation++;
}
console.log(JSON.stringify({scope:'bounded reference fragment only',uniqueParses:syntax,rejectedSyntax:mutations,contextJudgments:contexts,explicitKindChecks:explicit,fieldOrderChecks:order,duplicateFieldRejections:4,recursiveContextChecks:recursive,zeroKindPairChecks:zeroSeparation}));
