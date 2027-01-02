// Type text, values and command bytes from architecture/event-sourced-storage-v1.md,
// shared by the tests of both storage versions. This is not an Atto compiler.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const SCALARS = ['int', 'bool', 'string'];
export const sha = bytes => createHash('sha256').update(bytes).digest();
export const sha_hex = bytes => sha(bytes).toString('hex');
export const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
export const i64 = n => { const b = Buffer.alloc(8); b.writeBigInt64BE(BigInt(n)); return b; };
export const prefixed = bytes => Buffer.concat([u32(Buffer.byteLength(bytes)), Buffer.from(bytes)]);

export function parse_type(text) {
  if (SCALARS.includes(text)) return {text, kind: text};
  const match = /^(record|enum)\n((?:[^\n]+\n)+)$/.exec(text);
  assert(match, 'UNSUPPORTED_TYPE');
  const lines = match[2].split('\n').slice(0, -1);
  const fields = part => {
    const list = part.split(',').map(field => {
      const m = /^([A-Za-z_][A-Za-z0-9_]*):(int|bool|string)$/.exec(field);
      assert(m, 'UNSUPPORTED_TYPE');
      return {name: m[1], type: m[2]};
    });
    assert(list.length <= 64 && new Set(list.map(f => f.name)).size === list.length, 'UNSUPPORTED_TYPE');
    return list;
  };
  if (match[1] === 'record') {
    assert(lines.length === 1, 'UNSUPPORTED_TYPE');
    return {text, kind: 'record', cases: [{name: '', fields: fields(lines[0])}]};
  }
  const cases = lines.map(line => {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\{(.*)\}$/.exec(line);
    assert(m, 'UNSUPPORTED_TYPE');
    return {name: m[1], fields: m[2] === '' ? [] : fields(m[2])};
  });
  assert(cases.length <= 256 && new Set(cases.map(c => c.name)).size === cases.length, 'UNSUPPORTED_TYPE');
  return {text, kind: 'enum', cases};
}

const scalar = (type, value) => type === 'int' ? i64(value) : type === 'bool' ? Buffer.from([value ? 1 : 0]) : prefixed(value);
const case_of = (type, value) => type.cases.find(c => c.name === (value.case ?? ''));
const field_bytes = (one, value) => Buffer.concat(one.fields.map(f => scalar(f.type, value.fields[f.name])));

export function encode(type, value) {
  if (!type.cases) return scalar(type.kind, value);
  const one = case_of(type, value);
  const position = type.kind === 'enum' ? u32(type.cases.indexOf(one) + 1) : Buffer.alloc(0);
  return Buffer.concat([position, field_bytes(one, value)]);
}

export function command_bytes(type, value) {
  if (type.kind === 'int') return encode(type, value);
  if (!type.cases) return Buffer.concat([prefixed(type.text), encode(type, value)]);
  const one = case_of(type, value);
  const shape = `${type.kind} ${one.name}{${one.fields.map(f => `${f.name}:${f.type},`).join('')}}`;
  return Buffer.concat([prefixed(shape), field_bytes(one, value)]);
}

export function decode(type, bytes) {
  let at = 0;
  const take = count => {
    if (count > bytes.length - at) throw new Error('CORRUPT_VALUE');
    return bytes.subarray(at, at += count);
  };
  const read = kind => {
    if (kind === 'int') return take(8).readBigInt64BE().toString();
    if (kind === 'bool') {
      const flag = take(1)[0];
      if (flag > 1) throw new Error('CORRUPT_VALUE');
      return flag === 1;
    }
    const text = take(take(4).readUInt32BE());
    try { return new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(text); }
    catch { throw new Error('CORRUPT_VALUE'); }
  };
  let value;
  if (!type.cases) value = read(type.kind);
  else {
    const position = type.kind === 'enum' ? take(4).readUInt32BE() : 1;
    const one = type.cases[position - 1];
    if (!one) throw new Error('UNKNOWN_CASE');
    value = {...(type.kind === 'enum' && {case: one.name}), fields: Object.fromEntries(one.fields.map(f => [f.name, read(f.type)]))};
  }
  if (at !== bytes.length) throw new Error('CORRUPT_VALUE');
  return value;
}
