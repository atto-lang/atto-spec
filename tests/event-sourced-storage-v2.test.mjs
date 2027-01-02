// Recomputes the shared vectors from architecture/event-sourced-storage-v2.md.
// The expected rows come from the Rust journal. This is separate code, not an Atto compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {command_bytes, encode, i64, parse_type, prefixed, sha, u32} from './event-sourced-storage-codec.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const vectors = JSON.parse(read('../conformance/event-sourced-storage/vectors-v2.json'));
const blob = bytes => ({blob: Buffer.from(bytes).toString('hex')});
const digest = (domain, ...parts) => sha(Buffer.concat([Buffer.from(`${domain}\0`), ...parts.flatMap(part => [i64(Buffer.byteLength(part)), Buffer.from(part)])]));

export const stream_bytes = ({tenant, namespace, actor_type, key}) =>
  Buffer.concat([Buffer.from([1]), prefixed(tenant), prefixed(namespace), prefixed(actor_type), Buffer.from([1]), prefixed(key)]);
const effect_id = (stream, operation, position) => digest('atto-effect-v1', stream, operation, i64(position)).toString('hex');

// The two programs behind the shared streams. Each throws for a checked failure.
const checked = n => { if (BigInt.asIntN(64, n) !== n) throw new Error('E_INTEGER_OVERFLOW'); return String(n); };
const programs = {
  'BankAccount.account': {
    initial: {fields: {balance: '0', owner: ''}},
    decide: ({fields: {balance}}, {case: name, fields}) =>
      name === 'Open' ? {events: [{case: 'Opened', fields}]}
      : name === 'Deposit' ? {events: fields.amount === '0' ? [] : [{case: 'Deposited', fields}]}
      : BigInt(fields.amount) > BigInt(balance) ? {reason: 'not enough money'} : {events: [{case: 'Withdrawn', fields}]},
    apply_event: ({fields: a}, {case: name, fields}) => ({fields:
      name === 'Opened' ? {...a, owner: fields.owner}
      : {...a, balance: checked(BigInt(a.balance) + BigInt(fields.amount) * (name === 'Deposited' ? 1n : -1n))}}),
    effects: ({fields: a}, {case: name, fields}) => name === 'Withdrawn' ? [{fields: {amount: fields.amount, balance: a.balance, owner: a.owner}}] : [],
  },
  'Counter.total': {
    initial: '0',
    decide: (_, change) => ({events: [change === '0' ? {case: 'Reset', fields: {}} : {case: 'Added', fields: {amount: change}}]}),
    apply_event: (total, {case: name, fields}) => name === 'Reset' ? '0' : checked(BigInt(total) + BigInt(fields.amount)),
    effects: () => [],
  },
};

// Event kind and payload: an enum keeps its case position outside the payload.
function event_of(type, value) {
  const bytes = encode(type, value);
  return type.kind === 'enum' ? {kind: bytes.readUInt32BE(0), payload: bytes.subarray(4)} : {kind: 1, payload: bytes};
}

/// What an owner asks of the journal. Checks each step's answer on the way.
export function journal_calls(stream) {
  const id = stream_bytes(stream.stream), program = programs[stream.stream.actor_type], calls = [];
  const [state_type, command_type] = [stream.state_type, stream.command_type].map(parse_type);
  const effect_type = stream.effect_type && parse_type(stream.effect_type);
  let owner, state = program.initial, head = 0, declared = {number: 0};
  const stored = new Map();
  for (const step of stream.steps) {
    if (step.do === 'take') {
      owner = step;
      calls.push({do: 'fence', id, epoch: step.epoch});
    } else if (step.do === 'delivered') {
      calls.push({do: 'delivered', id, epoch: owner.epoch, operation: step.operation_id, position: step.position});
      assert.equal(step.effect_id, effect_id(id, step.operation_id, step.position));
    } else if (step.do === 'snapshot') {
      calls.push({do: 'snapshot', id, epoch: owner.epoch, sequence: head, state: Buffer.concat([Buffer.from(owner.replay_rules, 'hex'),
        sha(state_type.text), u32(declared.number), sha(declared.type), encode(state_type, state)])});
    } else {
      const command = command_bytes(command_type, step.command), old = stored.get(step.operation_id);
      const answer = (() => {
        if (old) return old.command.equals(command) ? {...old.answer, duplicate: true} : {status: 'CONFLICT'};
        const events = [], outbox = [];
        let next = state, type = declared, decision;
        try {
          decision = program.decide(state, step.command);
          for (const event of decision.events ?? []) {
            if (owner.event_type !== type.type) {
              type = {number: type.number + 1, type: owner.event_type};
              events.push({kind: 0, schema: type.number, payload: Buffer.from(type.type)});
            }
            events.push({schema: type.number, ...event_of(parse_type(owner.event_type), event)});
            next = program.apply_event(next, event);
            for (const effect of program.effects(next, event)) outbox.push(Buffer.concat([prefixed(effect_type.text), encode(effect_type, effect)]));
          }
        } catch (fault) { return {status: 'FAULT', reason: fault.message}; }
        const refused = decision.reason !== undefined;
        calls.push({do: 'append', id, epoch: owner.epoch, expected: head, operation: step.operation_id, request: sha(command),
          receipt: refused ? Buffer.concat([Buffer.from([2]), prefixed(decision.reason)]) : Buffer.from([1]), events, outbox});
        [state, head, declared] = [next, head + events.length, type];
        const answer = {status: refused ? 'REFUSED' : 'COMMITTED', version: String(head), ...(refused && {reason: decision.reason})};
        stored.set(step.operation_id, {command, answer});
        return {...answer, duplicate: false};
      })();
      assert.deepEqual(step.answer, answer, step.operation_id);
      if (step.state !== undefined) assert.deepEqual(step.state, state, step.operation_id);
    }
  }
  return calls;
}

/// The rows that those calls leave behind.
function rows_of(calls) {
  const rows = {streams: [], events: [], operations: [], outbox: [], snapshots: []};
  for (const call of calls) {
    const stream = blob(call.id), epoch = call.epoch;
    let row = rows.streams.find(r => r.id.blob === stream.blob);
    if (call.do === 'fence') {
      if (!row) rows.streams.push(row = {id: stream, epoch, head: '0', digest: blob(digest('atto-journal-genesis-v1', call.id))});
      row.epoch = epoch;
    } else if (call.do === 'append') {
      for (const {kind, schema, payload} of call.events) {
        row.head = String(Number(row.head) + 1);
        row.digest = blob(digest('atto-journal-event-v1', Buffer.from(row.digest.blob, 'hex'), i64(row.head), i64(epoch), call.operation, u32(kind), u32(schema), payload));
        rows.events.push({stream, sequence: row.head, epoch, operation: call.operation, kind: String(kind), schema: String(schema), payload: blob(payload), digest: row.digest});
      }
      rows.operations.push({stream, operation: call.operation, request: blob(digest('atto-journal-request-v1', call.request)), head: row.head, events: String(call.events.length), reply: blob(call.receipt)});
      for (const [position, payload] of call.outbox.entries())
        rows.outbox.push({entry: String(rows.outbox.length + 1), stream, operation: call.operation, position: String(position), payload: blob(payload), delivered: '0'});
    } else if (call.do === 'delivered') {
      rows.outbox.find(r => r.operation === call.operation && r.position === call.position).delivered = '1';
    } else {
      const event = Buffer.from(row.digest.blob, 'hex');
      rows.snapshots = [{stream, sequence: row.head, epoch, schema: '1', state: blob(call.state),
        digest: blob(digest('atto-journal-snapshot-v1', event, i64(row.head), i64(epoch), u32(1), call.state))}];
    }
  }
  return rows;
}

test('each stream leaves exactly the rows that the Rust journal stored', () => {
  assert.equal(vectors.streams.length, 2);
  for (const stream of vectors.streams) {
    assert.equal(stream.stream_id, stream_bytes(stream.stream).toString('hex'));
    assert.deepEqual(stream.rows, rows_of(journal_calls(stream)), stream.name);
  }
});

test('the streams show each rule that version 2 adds', () => {
  const [bank, counter] = vectors.streams, answers = bank.steps.filter(s => s.do === 'command').map(s => s.answer);
  const has = wanted => answers.some(a => Object.entries(wanted).every(([k, v]) => a[k] === v));
  assert(has({status: 'REFUSED', duplicate: false}) && has({status: 'REFUSED', duplicate: true}), 'a refusal is stored');
  assert(has({status: 'COMMITTED', duplicate: true}) && has({status: 'CONFLICT'}) && has({status: 'FAULT'}));
  assert(bank.rows.operations.some(r => r.events === '0' && r.reply.blob === '01'), 'an accepted command without events is stored');
  assert.deepEqual([...new Set(bank.rows.outbox.map(r => r.delivered))].sort(), ['0', '1']);
  assert(new Set(bank.rows.events.map(r => r.epoch)).size > 1, 'events of two owners');
  assert.deepEqual(counter.rows.events.filter(r => r.kind === '0').map(r => r.schema), ['1', '2', '3']);
});

test('the page names every table and digest', () => {
  const page = read('../architecture/event-sourced-storage-v2.md');
  for (const sql of vectors.schema) {
    const table = /^CREATE TABLE (\w+)/.exec(sql)?.[1];
    if (table) assert(page.includes(`| \`${table}\` |`), table);
  }
  for (const name of ['genesis', 'request', 'event', 'snapshot']) assert(page.includes(`\`atto-journal-${name}-v1\``), name);
});
