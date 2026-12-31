// Host-only reference model of language/package-names-v1.md; not compiler evidence.
import { readFileSync } from 'node:fs';

export const registry = JSON.parse(readFileSync(new URL('../conformance/package-names-v1.json', import.meta.url), 'utf8'));
const { codeHosts, reservedHosts, maxLength } = registry;

const LEVEL = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const refuse = (reason) => ({ reason });

/** Splits a name, or says which rule it breaks. */
export function parse(name) {
  const at = name.startsWith('@');
  const parts = name.slice(at ? 1 : 0).split('.');
  if (parts.length < (at ? 3 : 4)) return refuse('parts');
  if (name.length > maxLength) return refuse('length');
  const owner = parts.slice(0, -2), [project, pkg] = parts.slice(-2);
  if (![project, pkg].every((part) => LEVEL.test(part))) return refuse('part');
  const host = owner.slice(0, 2).join('.');
  let kind;
  if (at && owner.length === 1) {
    kind = 'github';
    if (!LEVEL.test(owner[0])) return refuse('part');
  } else if (codeHosts.includes(host) || reservedHosts.includes(host)) {
    if (owner.length !== 3 || reservedHosts.includes(host)) return refuse('code-host');
    if (!LEVEL.test(owner[2])) return refuse('part');
    if (!at) return refuse('add-at');
    kind = 'code-host';
  } else {
    if (!owner.every((part) => LABEL.test(part)) || /^\d+$/.test(owner[0])) return refuse('part');
    if (at) return refuse('drop-at');
    kind = 'domain';
  }
  return { kind, owner: (at ? '@' : '') + owner.join('.'), project, package: pkg };
}

export const npmForm = ({ owner, project, package: pkg }) => `@${owner.replace('@', '')}/${project}.${pkg}`;
export const folder = ({ kind, owner, project, package: pkg }) =>
  [kind === 'github' ? owner.slice(1) : owner, project, pkg].join('/');

export function fromNpm(npm) {
  const [scope, rest] = npm.slice(1).split('/');
  const account = !scope.includes('.') || codeHosts.includes(scope.split('.').slice(0, 2).join('.'));
  return `${account ? '@' : ''}${scope}.${rest}`;
}
