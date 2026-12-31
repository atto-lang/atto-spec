// Reference arithmetic targets grant no authority and cannot attest guest support.
import {isDeepStrictEqual} from "node:util";
import {readProfileFile} from "./load-registry.mjs";
import {validateArchitectures} from "./architectures.mjs";

const expected = [
  ["amd64-linux",64,64,[1,15],"unqualified"],
  ["aarch64-freestanding-none",64,64,[4,4],"unqualified"],
  ["thumb-freestanding-eabi",32,32,[2,4],"require_fallback_or_reject","cortex_m4"],
  ["x86-freestanding-none",32,32,[1,15],"unqualified"],
  ["riscv32-freestanding-none",32,32,[2,4],"unqualified"],
  ["riscv64-freestanding-none",64,64,[2,4],"unqualified"],
  ["wasm32-freestanding",32,null,null,"no_shared_memory"]
].map(([id,pointer_bits,gpr_bits,instruction_bytes,atomic64,cpu]) =>
  ({id,pointer_bits,gpr_bits,instruction_bytes,atomic64,...(cpu ? {cpu} : {})}));

export function checkPortable64(doc) {
  const reference = {endian:"little",integer_bits:64,limb_bits:32,
    operations:["add","sub","mul","div","rem"],signedness:["unsigned","signed"]};
  if (!Array.isArray(doc?.targets) || doc.targets.length !== expected.length ||
      !isDeepStrictEqual(doc,{schema:"portable64-v1",guest:"NOT_EXECUTED",reference,targets:doc.targets}))
    throw Error("invalid portable64 reference contract");
  for (const row of expected)
    if (!isDeepStrictEqual(doc.targets.find(t=>t?.id===row.id),row))
      throw Error("invalid or missing portable64 target " + row.id);
  return doc;
}

export async function portable64() {
  return checkPortable64(await readProfileFile(new URL("../architectures/portable64-v1.json",import.meta.url)));
}

// These describe C layouts under the exact probe triples, not feature grants.
// In particular ordinary alignment cannot establish atomicity or SIMD support.
const layouts = new Map([
  ["amd64-linux", ["x86_64-linux-gnu", 8]],
  ["aarch64-freestanding-none", ["aarch64-none-elf", 8]],
  ["thumb-freestanding-eabi", ["thumbv7em-none-eabi", 8]],
  ["x86-freestanding-none", ["i386-none-elf", 4]],
  ["riscv32-freestanding-none", ["riscv32-none-elf", 8]],
  ["riscv64-freestanding-none", ["riscv64-none-elf", 8]],
  ["wasm32-freestanding", ["wasm32-unknown-unknown", 8]],
]);

function layout(row) {
  const entry = layouts.get(row.id);
  if (!entry) throw Error("E_TARGET_LAYOUT: unknown reference " + row.id);
  const [clangTriple, i64AlignmentBytes] = entry;
  return {clangTriple, endian:"little", pointerAlignmentBytes:row.pointer_bits / 8,
    i64AlignmentBytes, simd:"unqualified", atomic64:row.atomic64};
}

export async function inspectTargets(action,args){
  const ref=await portable64();
  const machines=await readProfileFile(new URL("../architectures/v1.json",import.meta.url));
  const validation=validateArchitectures(machines);
  if(!validation.ok) throw Error(validation.errors.join("\n"));
  const compilerTriples=machines.targets.map(t=>t.triple);
  const referenceOnly=ref.targets.map(t=>t.id);
  if(referenceOnly.some(id=>compilerTriples.includes(id))) throw Error("ambiguous target ID");
  for(const row of ref.targets) layout(row);
  const narrow=checkNarrow(await readProfileFile(new URL("../architectures/narrow-v1.json",import.meta.url)));
  if(narrow.targets.some(t=>compilerTriples.includes(t.id)||referenceOnly.includes(t.id)))
    throw Error("ambiguous narrow target ID");
  if(action==="narrow" && !args.length) return narrow;
  if(action==="list" && !args.length) return {compilerTriples,referenceOnly};
  if(action==="check" && !args.length)
    return {structuralCheck:"OK",compilerTriples:compilerTriples.length,referenceOnly:referenceOnly.length};
  if(action==="describe" && args.length===1){
    const machine=machines.targets.find(t=>t.triple===args[0]);
    const row=ref.targets.find(t=>t.id===args[0]);
    if(machine) return {kind:"compiler",target:machine};
    if(row) return {kind:"referenceOnly",guest:ref.guest,target:row,layout:layout(row),reference:ref.reference};
    throw Error("unknown target "+args[0]);
  }
  if(action==="require" && args.length===2){
    const [id,feature]=args;
    const row=ref.targets.find(t=>t.id===id);
    if(!row) throw Error("E_TARGET_REFERENCE: unknown reference target " + id);
    if(feature!=="simd" && feature!=="atomic64")
      throw Error("E_TARGET_FEATURE: unknown feature " + feature);
    throw Error("E_TARGET_UNQUALIFIED: " + id + " " + feature + " " + layout(row)[feature]);
  }
  throw Error("usage: targets narrow | targets list | targets describe <id> | targets check | targets require <reference-id> <atomic64|simd>");
}

// Separate ABI probes preserve the existing seven portable64 execution fixtures.
export function checkNarrow(doc) {
  const targets = [
    ["avr-atmega328p", "avr", ["-mmcu=atmega328p"], 8, 1, 83],
    ["msp430-small", "msp430-none-elf", [], 16, 2, 105]
  ].map(([id, clangTriple, cpuFlags, gprBits, alignment, elfMachine]) => ({
    id, clangTriple, cpuFlags, gprBits, pointerBits:16, intBits:16,
    pointerAlignmentBytes:alignment, i64AlignmentBytes:alignment, elfMachine
  }));
  if (!isDeepStrictEqual(doc, {schema:"narrow-v1", guest:"NOT_EXECUTED", targets}))
    throw Error("invalid narrow ABI probe contract");
  return doc;
}
