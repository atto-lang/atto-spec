import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "conformance/negative");
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const results = JSON.parse(readFileSync(join(dir, "results.json"), "utf8"));

test("results.json records both backends for every manifest case", () => {
  assert.equal(results.schema_version, 1);
  assert.equal(Object.keys(results.cases).length, manifest.cases.length);
  for (const c of manifest.cases) {
    const per = results.cases[c.id];
    assert.ok(per, `${c.id}: missing from results.json`);
    for (const backend of ["atto-source.rs", "atto-source.llvm"]) {
      assert.ok(per[backend], `${c.id}: missing ${backend}`);
      assert.match(per[backend].commit, /^[0-9a-f]{40}$/, `${c.id}/${backend}: commit must be a full SHA`);
      assert.ok(["ACCEPTED", "REJECTED-RULE", "REJECTED-OTHER"].includes(per[backend].classification));
      assert.ok(per[backend].diagnostic, `${c.id}/${backend}: diagnostic recorded`);
    }
  }
});

test("no case is claimed PASS without rule-level rejection on >=2 backends", () => {
  for (const c of manifest.cases) {
    const ruleLevel = Object.values(results.cases[c.id]).filter((v) => v.classification === "REJECTED-RULE").length;
    if (ruleLevel < 2) {
      assert.equal(c.status, "NOT_EXECUTED", `${c.id}: only ${ruleLevel} rule-level rejection(s); must stay NOT_EXECUTED`);
    }
  }
});

test("LLVM rule-level rejections are present (guest evidence exists)", () => {
  const ruleLevel = Object.values(results.cases).filter((per) => per["atto-source.llvm"]?.classification === "REJECTED-RULE");
  assert.ok(ruleLevel.length >= 5, `expected >=5 LLVM rule-level rejections, found ${ruleLevel.length}`);
});
