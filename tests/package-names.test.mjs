// Host-only reference model of package names; not compiler evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Grammar } from '../tools/grammar-recognizer.mjs';
import { folder, fromNpm, npmForm, parse, registry } from './package-name-model.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const spec = read('language/package-names-v1.md');
const grammar = Grammar.load();
const { codeHosts, reservedHosts, maxLength } = registry;

for (const { name, npm, folder: path, unquoted, ...parts } of registry.valid) {
  test(`name: ${name.slice(0, 60)}`, () => {
    const got = parse(name);
    assert.deepEqual(got, parts);
    assert.equal(npmForm(got), npm);
    assert.equal(fromNpm(npm), name);
    assert.equal(folder(got), path);
    assert.ok(grammar.accepts('import_decl', `import x from pkg '${name}';`));
    assert.equal(grammar.accepts('import_decl', `import x from pkg ${name};`), unquoted);
  });
}

for (const { name, reason } of registry.invalid) {
  test(`refused: ${JSON.stringify(name).slice(0, 60)}`, () => assert.deepEqual(parse(name), { reason }));
}

test('no two names share an npm form or a folder', () => {
  for (const key of ['name', 'npm', 'folder']) {
    assert.equal(new Set(registry.valid.map((c) => c[key])).size, registry.valid.length, key);
  }
});

test('the document lists the same hosts and stays a target', () => {
  const rows = [...spec.matchAll(/^\| \S+ \| `([a-z.]+)` \|$/gm)].map(([, prefix]) => prefix);
  assert.deepEqual(rows, codeHosts);
  for (const host of reservedHosts) assert.ok(spec.includes(`\`${host}\``), host);
  assert.ok(spec.includes(`at most ${maxLength} characters`));
  assert.match(spec, /\*\*Status: TARGET[\s\S]*NOT_EXECUTED/);
});
