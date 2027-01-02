// Recomputes the shared storage vectors from architecture/event-sourced-storage-v1.md.
// The expected bytes and rows come from the Java runtime. This is separate code, not an Atto compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {command_bytes, decode, encode, i64, parse_type, prefixed, sha, sha_hex, u32} from './event-sourced-storage-codec.mjs';

const vectors = JSON.parse(readFileSync(new URL('../conformance/event-sourced-storage/vectors-v1.json', import.meta.url), 'utf8'));

// The two programs behind the shared streams.
const events_of = {
  'BankAccount.account': (account, {case: name, fields}) => ({
    Open: [{case: 'Opened', fields}], Deposit: [{case: 'Deposited', fields}], Withdraw: [{case: 'Withdrawn', fields}],
    Close: [...(BigInt(account.fields.balance) > 0n ? [{case: 'Withdrawn', fields: {amount: account.fields.balance}}] : []), {case: 'Closed', fields: {}}],
  })[name],
  'Counter.total': (_, change) => [change === '0' ? {case: 'Reset', fields: {}} : {case: 'Added', fields: {amount: change}}],
};
const apply_event = {
  'BankAccount.account': ({fields: a}, {case: name, fields}) => ({fields: {
    Opened: () => ({...a, owner: fields.owner}),
    Deposited: () => ({...a, balance: String(BigInt(a.balance) + BigInt(fields.amount))}),
    Withdrawn: () => ({...a, balance: String(BigInt(a.balance) - BigInt(fields.amount))}),
    Closed: () => ({...a, closed: true}),
  }[name]()}),
  'Counter.total': (total, {case: name, fields}) => name === 'Reset' ? '0' : String(BigInt(total) + BigInt(fields.amount)),
};
const initial = {'BankAccount.account': {fields: {balance: '0', closed: false, owner: ''}}, 'Counter.total': '0'};

function expected_rows(stream) {
  const {tenant, actor, slot} = stream;
  const key = {tenant, actor, slot};
  const state_type = parse_type(stream.state_type), command_type = parse_type(stream.command_type);
  const rows = Object.fromEntries(['event_digests', 'event_types', 'events', 'heads', 'receipt_proofs', 'receipts']
    .map(name => [`command_v2_${name}`, []]));
  let state = initial[slot], version = 0;
  const types = [], stored = new Map();
  for (const operation of stream.operations) {
    const owner = stream.owners.find(o => o.epoch === operation.epoch);
    const bytes = command_bytes(command_type, operation.command), op_id = operation.operation_id;
    if (stored.has(op_id)) {
      const old = stored.get(op_id), same = old.bytes.equals(bytes);
      assert.equal(operation.status, same ? 'COMMITTED' : 'CONFLICT');
      if (same) assert.deepEqual([operation.duplicate, operation.version, operation.state], [true, String(old.version), old.state]);
      continue;
    }
    if (operation.status !== 'COMMITTED') continue; // Refused: nothing is stored.
    if (!types.includes(owner.event_type)) {
      types.push(owner.event_type);
      rows.command_v2_event_types.push({...key, schema: String(types.length), type: owner.event_type});
    }
    const schema = types.indexOf(owner.event_type) + 1, event_type = parse_type(owner.event_type);
    const events = events_of[slot](state, operation.command), payloads = events.map(e => encode(event_type, e));
    const first = version + 1;
    for (const [i, payload] of payloads.entries()) {
      state = apply_event[slot](state, events[i]);
      version += 1;
      rows.command_v2_events.push({...key, version: String(version), op_id, schema: String(schema), payload: {blob: payload.toString('hex')}});
      rows.command_v2_event_digests.push({...key, version: String(version), digest: sha_hex(Buffer.concat([
        ...['atto-command-v2-event-v1', tenant, actor, slot, op_id].map(prefixed), i64(version), u32(schema), prefixed(payload)]))});
    }
    const result = Buffer.concat([encode(state_type, state), sha(state_type.text), Buffer.from(owner.replay_rules, 'hex')]);
    rows.command_v2_receipts.push({...key, op_id, command_hash: sha_hex(bytes), first_version: String(first), last_version: String(version),
      event_count: String(events.length), result_bytes: {blob: result.toString('hex')}});
    rows.command_v2_receipt_proofs.push({...key, op_id, result_digest: sha_hex(result),
      events_digest: sha_hex(`[${schema},[${payloads.map(p => `"${p.toString('base64')}"`).join(',')}]]`)});
    assert.deepEqual([operation.duplicate, operation.version, operation.state], [false, String(version), state]);
    stored.set(op_id, {bytes, version, state});
  }
  rows.command_v2_heads.push({...key, version: String(version)});
  rows.fences = [{tenant, actor, epoch: stream.owners.at(-1).epoch}];
  return rows;
}

test('values have exactly the given bytes', () => {
  assert(vectors.values.length >= 13);
  for (const {type, value, encoding, identity} of vectors.values) {
    const parsed = parse_type(type);
    assert.equal(encode(parsed, value).toString('hex'), encoding);
    assert.equal(command_bytes(parsed, value).toString('hex'), identity);
    assert.deepEqual(decode(parsed, Buffer.from(encoding, 'hex')), value);
  }
});

test('other bytes and other types are rejected', () => {
  assert(vectors.invalid_bytes.length >= 17 && vectors.invalid_types.length >= 14);
  for (const {type, bytes, error} of vectors.invalid_bytes)
    assert.throws(() => decode(parse_type(type), Buffer.from(bytes, 'hex')), {message: error}, `${type} ${bytes}`);
  for (const type of vectors.invalid_types) assert.throws(() => parse_type(type), {message: 'UNSUPPORTED_TYPE'}, JSON.stringify(type));
});

test('fields are sorted by name:type', () => {
  const {declared, type} = vectors.field_order;
  assert.equal(`record\n${[...declared].sort().join(',')}\n`, type);
  const names = declared.map(field => field.split(':')[0]).sort();
  assert.notDeepEqual(parse_type(type).cases[0].fields.map(f => f.name), names, 'sorting by name alone differs');
});

test('an event type may only gain enum cases at the end', () => {
  for (const {from, to, allowed} of vectors.type_changes)
    assert.equal(from === to || from.startsWith('enum\n') && to.startsWith(from), allowed, `${from} -> ${to}`);
});

test('each stream leaves exactly the rows that Java stored', () => {
  assert.equal(vectors.streams.length, 2);
  for (const stream of vectors.streams) assert.deepEqual(stream.rows, expected_rows(stream), stream.name);
});

test('the page names every table', () => {
  const page = readFileSync(new URL('../architecture/event-sourced-storage-v1.md', import.meta.url), 'utf8');
  for (const sql of vectors.schema) {
    const table = /^CREATE TABLE (\w+)/.exec(sql)?.[1];
    if (table) assert(page.includes(`| \`${table}\` |`), table);
  }
});
