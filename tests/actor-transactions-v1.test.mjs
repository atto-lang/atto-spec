// Computes the shared rows from architecture/actor-transactions-v1.md and storage v2.
// The expected rows come from the Rust journal. This is separate code, not an Atto compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {command_bytes, decode, encode, i64, parse_type, prefixed, sha, u32} from './event-sourced-storage-codec.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const vectors = JSON.parse(read('../conformance/event-sourced-storage/transaction-vectors-v1.json'));
const digest = (domain, ...parts) => sha(Buffer.concat([Buffer.from(`${domain}\0`), ...parts.flatMap(part => [i64(Buffer.byteLength(part)), Buffer.from(part)])]));
const blob = bytes => ({blob: bytes.toString('hex')});
const command_type = parse_type('enum\nOpen{owner:string}\nDeposit{amount:int}\nWithdraw{amount:int}\nClose{}\n');
const event_type = parse_type('enum\nOpened{owner:string}\nDeposited{amount:int}\nWithdrawn{amount:int}\nClosed{}\n');
const stream_of = key => Buffer.concat([Buffer.from([1]), ...['tenant-a', 'demo.bank', 'BankAccount.account'].map(prefixed), Buffer.from([1]), prefixed(key)]);

// The parts of bank_account.atto that the steps use.
const decide = (balance, {case: name, fields}) =>
  name === 'Open' ? {event: {case: 'Opened', fields}}
  : name === 'Deposit' ? {event: {case: 'Deposited', fields}, next: balance + BigInt(fields.amount)}
  : BigInt(fields.amount) > balance ? {reason: 'insufficient funds'}
  : {event: {case: 'Withdrawn', fields}, next: balance - BigInt(fields.amount)};

/// `sorted` and `named` turn off one rule each, for the last test.
function run({sorted = true, named = true} = {}) {
  const actors = new Map(), events = [], operations = [];
  let owned;
  for (const step of vectors.steps) {
    if (step.take) {
      owned = step.take.map(key => {
        const id = stream_of(key);
        if (!actors.has(key)) actors.set(key, {id, epoch: 0, head: 0, balance: 0n, digest: digest('atto-journal-genesis-v1', id), stored: new Map()});
        actors.get(key).epoch++;
        return actors.get(key);
      });
      continue;
    }
    const parts = step.commands.map(([number, bytes]) => {
      const command = decode(command_type, Buffer.from(bytes, 'hex'));
      return {actor: owned[number], command, request: sha(command_bytes(command_type, command))};
    });
    const streams = parts.map(part => part.actor.id);
    if (sorted) { streams.sort(Buffer.compare); parts.sort((a, b) => Buffer.compare(a.actor.id, b.actor.id)); }
    const all = digest('atto-transaction-v1', ...parts.flatMap(part => [part.actor.id, part.request]));
    const request = step.alone ? digest('atto-journal-request-v1', parts[0].request)
      : digest('atto-journal-request-to-all-v1', digest('atto-journal-request-v1', all), ...streams);
    const before = parts.map(part => part.actor.stored.get(step.operation));
    if (before.some(Boolean)) {
      assert(before.every(one => one.equals(request)), 'a repeat has the same request');
      continue;
    }
    const answers = parts.map(part => decide(part.actor.balance, part.command)), refused = answers.some(answer => answer.reason !== undefined);
    assert.equal(step.status, refused ? 'REFUSED' : 'COMMITTED');
    for (const [i, {actor}] of parts.entries()) {
      const {event, next, reason} = answers[i], stream = blob(actor.id), list = [];
      if (!refused) {
        if (actor.head === 0) list.push({kind: 0, payload: Buffer.from(event_type.text)});
        const bytes = encode(event_type, event);
        list.push({kind: bytes.readUInt32BE(0), payload: bytes.subarray(4)});
        actor.balance = next ?? actor.balance;
      }
      for (const {kind, payload} of list) {
        actor.digest = digest('atto-journal-event-v1', actor.digest, i64(++actor.head), i64(actor.epoch), step.operation, u32(kind), u32(1), payload);
        events.push({stream, sequence: String(actor.head), epoch: String(actor.epoch), operation: step.operation, kind: String(kind), schema: '1', payload: blob(payload), digest: blob(actor.digest)});
      }
      const reply = reason !== undefined ? Buffer.concat([Buffer.from([2]), prefixed(reason)]) : Buffer.from([refused && named ? 3 : 1]);
      operations.push({stream, operation: step.operation, request: blob(request), head: String(actor.head), events: String(list.length), reply: blob(reply)});
      actor.stored.set(step.operation, request);
    }
  }
  const order = (a, b, ...keys) => keys.map(key => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0).find(Boolean) ?? 0;
  const stream = row => row.stream.blob;
  return {
    streams: [...actors.values()].sort((a, b) => Buffer.compare(a.id, b.id)).map(a => ({id: blob(a.id), epoch: String(a.epoch), head: String(a.head), digest: blob(a.digest)})),
    events: events.sort((a, b) => order(a, b, stream, row => Number(row.sequence))),
    operations: operations.sort((a, b) => order(a, b, stream, row => Number(row.head), row => row.operation)),
    outbox: [],
  };
}

test('the steps leave exactly the rows that the Rust journal stored', () => {
  assert.deepEqual(run(), vectors.rows);
});

test('the steps show a commit, a refusal, a repeat and a second owner', () => {
  const steps = vectors.steps.filter(step => step.operation && !step.alone);
  assert(steps.some(step => step.status === 'REFUSED'));
  const twice = steps.filter(step => step.operation === steps[0].operation);
  assert.equal(twice.length, 2);
  assert.notDeepEqual(twice[0].commands, twice[1].commands, 'the repeat has another order');
  assert.equal(vectors.steps.filter(step => step.take).length, 2);
  assert.deepEqual([...new Set(vectors.rows.operations.map(row => row.reply.blob.slice(0, 2)))].sort(), ['01', '02', '03']);
});

test('the rows depend on the order of the streams and on reply 03', () => {
  assert.throws(() => run({sorted: false}), /a repeat has the same request/);
  assert.notDeepEqual(run({named: false}), vectors.rows);
});

test('the pages name both digests', () => {
  for (const page of ['actor-transactions-v1', 'event-sourced-storage-v2'])
    for (const name of ['atto-transaction-v1', 'atto-journal-request-to-all-v1']) assert(read(`../architecture/${page}.md`).includes(`\`${name}\``), `${page}: ${name}`);
});
