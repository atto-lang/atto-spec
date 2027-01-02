// Source-only checks. No guest compiler or runtime is invoked here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../conformance/actor-init/' + file, import.meta.url), 'utf8');
const snapshot = read('snapshot.atto');
const restart = read('restart.atto');
const trace = JSON.parse(read('restart.json'));

test('startup examples use sealed state and consume their own input once', () => {
  for (const source of [snapshot, restart]) {
    assert.match(source, /state\s*\{\s*let int \w+;\s*\}/);
    assert.match(source, /on_start\(\): void \{\s*const data = self\.take_init\(\);/);
    assert.equal(source.match(/self\.take_init\(/g)?.length, 1);
    assert.match(source, /self\.handle_state\(critical-write/);
    assert.match(source, /self\.handle_state\(critical-read/);
    assert.doesNotMatch(source, /self\.(?:count|total)\b/);
  }
  assert.match(snapshot, /set step <- 9;/);
  assert.match(restart, /if mail\.value == 0; do\s*s\.total = Integer\.div_trunc\(s\.total, mail\.value\);/);
});

test('each negative case mutates the current positive source independently', () => {
  const diagnostics = new Set();
  for (const row of read('reject.tsv').trimEnd().split(/\r?\n/)) {
    const fields = row.split('\t');
    assert.equal(fields.length, 3, row);
    const [before, after, code] = fields;
    assert.ok(before && snapshot.includes(before), row);
    assert.notEqual(snapshot.replaceAll(before, after), snapshot, row);
    assert.match(code, /^E_[A-Z_]+$/);
    diagnostics.add(code);
  }
  for (const code of ['E_INIT_MISSING', 'E_INIT_UNKNOWN', 'E_INIT_TYPE', 'E_INIT_TAKE',
      'E_INIT_DUPLICATE', 'E_SPAWN_OPTION_DUPLICATE', 'E_SEALED']) {
    assert.ok(diagnostics.has(code), code);
  }
});

test('restart oracle preserves the last commit and unstarted mail order', () => {
  assert.equal(trace.fixture, 'restart.atto');
  assert.equal(trace.failing_mail, 0);
  assert.notEqual(trace.caller_seed_after_capture, trace.inputs.seed);
  const committed = trace.inputs.seed + trace.committed_mail;
  assert.equal(trace.expected.state_at_recovery, committed);
  const replies = [committed];
  for (const delta of [...trace.queued_before_failure, trace.sent_after_recovery]) {
    replies.push(replies.at(-1) + delta);
  }
  assert.deepEqual(replies, [44, 46, 49, 50]);
  assert.deepEqual(trace.expected.replies, replies);
  assert.equal(trace.expected.restarts, 1);
  assert.equal(trace.expected.failed_deliveries, 1);
  assert.equal(trace.expected.same_logical_reference, true);
  assert.equal(trace.expected.new_generation, true);
  assert.ok(read('README.md').includes('First reply 44, second incarnation replies 46.'));
});

test('grammar admits complete startup, supervision and explicit inherited config', async () => {
  const {Grammar} = await import('../tools/grammar-recognizer.mjs');
  const grammar = Grammar.load();
  for (const file of ['snapshot.atto', 'restart.atto', 'config.atto']) {
    const result = grammar.recognize('source_file', read(file));
    assert.ok(grammar.accepts('source_file', read(file)), file + ' ' + JSON.stringify(result).slice(0, 300));
  }
  assert.ok(grammar.accepts('spawn_section', 'supervisor = workers;'));
  assert.ok(!grammar.accepts('spawn_section', 'inherit { *; }'));
});
