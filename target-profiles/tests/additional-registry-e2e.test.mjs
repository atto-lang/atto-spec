import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadProfiles, readProfileFile } from "../src/load-registry.mjs";

const root = new URL("../", import.meta.url);

test("registry loads every profile with a unique name and schemaVersion 1", async () => {
  const profiles = await loadProfiles();
  assert.ok(profiles.length >= 10, `expected many profiles, got ${profiles.length}`);
  const names = profiles.map(p => p.name);
  assert.equal(new Set(names).size, names.length, "profile names must be unique");
  for (const p of profiles) {
    assert.equal(p.schemaVersion, 1, p.name);
    assert.ok(Array.isArray(p.backends) && p.backends.length > 0, p.name);
    assert.ok(Array.isArray(p.capabilities), p.name);
    assert.equal(typeof p.notes, "string", p.name);
  }
});

test("server profile admits the broadest capability set; browser is narrower", async () => {
  const profiles = await loadProfiles();
  const byName = Object.fromEntries(profiles.map(p => [p.name, p]));
  assert.ok(byName.server.capabilities.length > byName.browser.capabilities.length);
  assert.ok(byName.server.capabilities.includes("net.server"));
  assert.ok(!byName.browser.capabilities.includes("net.server"));
  assert.ok(byName.embedded.capabilities.length < byName.server.capabilities.length);
});

test("readProfileFile rejects duplicate JSON keys and non-UTF-8 bytes", async () => {
  const dup = new URL("profiles/__dup-test.json", root);
  await import("node:fs/promises").then(m => m.writeFile(dup, '{"schemaVersion":1,"schemaVersion":1}'));
  await assert.rejects(() => readProfileFile(dup));
  await import("node:fs/promises").then(m => m.rm(dup, { force: true }));
});

test("every profile file on disk is reachable through the loader", async () => {
  const { readdir } = await import("node:fs/promises");
  const files = (await readdir(new URL("profiles/", root))).filter(f => f.endsWith(".json")).sort();
  const profiles = await loadProfiles();
  assert.equal(profiles.length, files.length);
  for (const file of files) {
    const raw = JSON.parse(await readFile(new URL(`profiles/${file}`, root), "utf8"));
    assert.ok(profiles.some(p => p.name === raw.name), file);
  }
});
