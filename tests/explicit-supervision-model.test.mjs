import test from "node:test";
import assert from "node:assert/strict";
import {admit,shutdown} from "../scripts/explicit-supervision-model.mjs";
const state=()=>({id:"s",domain:"t",generation:1,open:true,quota:2,credits:2,children:new Set()});
const req=(over={})=>({explicit:true,ambiguous:false,kind:"SupervisorRef",authenticated:true,id:"s",domain:"t",generation:1,child:"a",...over});
for(const [name,over,expected] of [
 ["missing",{explicit:false},"COMPILE_REJECT"],
 ["ambiguous",{ambiguous:true},"COMPILE_REJECT"],
 ["wrong type",{kind:"ActorRef"},"COMPILE_REJECT"],
 ["forged",{authenticated:false},"REJECT"],
 ["foreign",{domain:"other"},"REJECT"],
 ["wrong id",{id:"other"},"REJECT"],
 ["stale",{generation:0},"REJECT"]
]) test(name,()=>{const s=state();assert.equal(admit(s,req(over)),expected);assert.equal(s.children.size,0);assert.equal(s.credits,2);});
test("admission then shutdown",()=>{const s=state();assert.equal(admit(s,req()),"ADMIT");assert.deepEqual(shutdown(s),["a"]);assert.equal(s.credits,2);assert.equal(admit(s,req()),"REJECT");});
test("shutdown then admission",()=>{const s=state();shutdown(s);assert.equal(admit(s,req()),"REJECT");assert.equal(s.children.size,0);});
for(const fault of ["cancel","allocation"]) test("rollback "+fault,()=>{const s=state();assert.equal(admit(s,req(),fault),"ROLLBACK");assert.equal(s.children.size,0);assert.equal(s.credits,2);});
test("duplicate and quota",()=>{const s=state();assert.equal(admit(s,req()),"ADMIT");assert.equal(admit(s,req()),"REJECT");assert.equal(admit(s,req({child:"b"})),"ADMIT");assert.equal(admit(s,req({child:"c"})),"REJECT");assert.equal(s.credits,0);});
test("independent control capacity",()=>{const s=state();s.credits=0;assert.equal(admit(s,req()),"REJECT");assert.equal(s.children.size,0);});
