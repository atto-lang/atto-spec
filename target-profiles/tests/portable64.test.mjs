import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {checkPortable64,checkNarrow,portable64} from "../src/portable64.mjs";
import {loadProfiles} from "../src/load-registry.mjs";
import {validateRegistry} from "../src/contract.mjs";

const cli=fileURLToPath(new URL("../bin/oreslang-target.mjs",import.meta.url));
const run=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,"targets",...args],{stdio:"pipe"}));

test("reference and audit documents stay outside permission grants",async()=>{
  assert.equal(validateRegistry(await loadProfiles()).ok,true);
  assert.equal(run("check").referenceOnly,7);
  const {compilerTriples,referenceOnly}=run("list");
  assert.equal(run("describe",compilerTriples[0]).kind,"compiler");
  for(const id of referenceOnly){
    assert.ok(!compilerTriples.includes(id));
    const item=run("describe",id);
    assert.equal(item.kind,"referenceOnly");
    assert.equal(item.guest,"NOT_EXECUTED");
    assert.equal(item.target.id,id);
  }
  for(const args of [["describe","not-a-target"],["describe"],["list","extra"],["check","extra"]])
    assert.throws(()=>run(...args),e=>e.status===2);
});

test("reject incomplete, duplicate, forged and internally inconsistent targets",async()=>{
  const source=await portable64();
  for(const mutate of [
    d=>d.targets.pop(), d=>d.targets[0]=d.targets[1], d=>d.guest="PASSED",
    d=>d.targets[0].grants=["net.client"], d=>d.targets[2].atomic64="lock_free",
    d=>d.targets[0].pointer_bits=32, d=>d.targets[1].instruction_bytes=[1,15],
    d=>d.targets[6].gpr_bits=64, d=>d.reference.operations.pop()
  ]){
    const doc=structuredClone(source);
    mutate(doc);
    assert.throws(()=>checkPortable64(doc));
  }
});

test("reference layouts are distinct from optional execution features",async()=>{
  for(const {id,pointer_bits,atomic64} of (await portable64()).targets){
    const {layout}=run("describe",id);
    assert.equal(layout.endian,"little");
    assert.equal(layout.pointerAlignmentBytes,pointer_bits/8);
    assert.equal(layout.i64AlignmentBytes,id==="x86-freestanding-none"?4:8);
    assert.equal(layout.atomic64,atomic64);
    for(const feature of ["atomic64","simd"]){
      assert.throws(()=>run("require",id,feature),e=>e.status===2 &&
        e.stderr.toString().includes("E_TARGET_UNQUALIFIED: "+id+" "+feature+" "+layout[feature]));
    }
  }
  assert.throws(()=>run("require","amd64-linux","unknown"),/E_TARGET_FEATURE/);
  assert.throws(()=>run("require","missing","simd"),/E_TARGET_REFERENCE/);
});

test("Clang validates reference layouts without running target code",{
  skip:!process.env.ATTO_CLANG
},async()=>{
  for(const {id,pointer_bits,cpu} of (await portable64()).targets){
    const {layout:l}=run("describe",id);
    const input = [
      "_Static_assert(__BYTE_ORDER__ == __ORDER_LITTLE_ENDIAN__, \"endian\");",
      "_Static_assert(sizeof(void*) * __CHAR_BIT__ == "+pointer_bits+", \"pointer bits\");",
      "_Static_assert(_Alignof(void*) == "+l.pointerAlignmentBytes+", \"pointer alignment\");",
      "_Static_assert(sizeof(long long) * __CHAR_BIT__ == 64, \"integer bits\");",
      "_Static_assert(_Alignof(long long) == "+l.i64AlignmentBytes+", \"i64 alignment\");"
    ].join("\n");
    execFileSync(process.env.ATTO_CLANG,["-target",l.clangTriple,
      ...(cpu==="cortex_m4"?["-mcpu=cortex-m4"]:[]),
      "-ffreestanding","-std=c11","-Werror","-x","c","-fsyntax-only","-"],{input});
  }
});

test("narrow probes cannot qualify compiler support or inject flags",()=>{
  const doc=run("narrow");
  for(const row of doc.targets){
    assert.throws(()=>run("require",row.id,"atomic64"),/E_TARGET_REFERENCE/);
    assert.throws(()=>run("describe",row.id),/unknown target/);
  }
  for(const change of [
    d=>d.targets[0].pointerBits=8, d=>d.targets[1].i64AlignmentBytes=8,
    d=>d.targets[0].cpuFlags.push("-march=native"), d=>d.guest="PASS",
    d=>d.targets[1].atomic64=true, d=>d.targets.pop()
  ]){
    const altered=structuredClone(doc);
    change(altered);
    assert.throws(()=>checkNarrow(altered));
  }
});

test("narrow probes emit actual little-endian ELF objects",{
  skip:!process.env.ATTO_CLANG
},()=>{
  for(const t of run("narrow").targets){
    const input=`
      _Static_assert(__CHAR_BIT__ == 8, "byte");
      _Static_assert(sizeof(int)*8 == ${t.intBits}, "int");
      _Static_assert(sizeof(void*)*8 == ${t.pointerBits}, "pointer");
      _Static_assert(_Alignof(void*) == ${t.pointerAlignmentBytes}, "pointer alignment");
      _Static_assert(sizeof(long long)==8 && _Alignof(long long)==${t.i64AlignmentBytes}, "i64");
      unsigned long long add(unsigned long long a, unsigned long long b){return a+b;}
    `;
    const elf=execFileSync(process.env.ATTO_CLANG,["-target",t.clangTriple,...t.cpuFlags,
      "-ffreestanding","-std=c11","-Werror","-x","c","-c","-","-o","-"],{input});
    assert.deepEqual([...elf.subarray(0,6)],[127,69,76,70,1,1]);
    assert.equal(elf.readUInt16LE(16),1);
    assert.equal(elf.readUInt16LE(18),t.elfMachine);
  }
});
