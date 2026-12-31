// Bounded model of host decisions. No memory safety or guest execution proof.
// node models/actor-placement-v1.mjs
import assert from 'node:assert/strict'
const bits = [false,true]
const domains = ['direct','A1','A2','B1']
function enter(actor,live,qualified) {
  if (!actor.grant) return false
  if (actor.domain === 'direct') return actor.trusted
  return live.includes(actor.domain) && (actor.trusted || qualified)
}
let checks = 0
for (const domain of domains)
for (const trusted of bits)
for (const grant of bits)
for (const qualified of bits)
for (const mode of ['SHARED','ISOLATED']) {
  const actor = {domain,trusted,grant,mode}
  // A is revoked then restarted while B remains alive.
  const trace = [['A1','B1'],['B1'],['A2','B1']].map(live => enter(actor,live,qualified))
  const permitted = grant && (trusted || qualified)
  const expected = {
    direct: Array(3).fill(grant && trusted),
    A1: [permitted,false,false],
    A2: [false,false,permitted],
    B1: Array(3).fill(permitted)
  }
  assert.deepEqual(trace,expected[domain])
  checks += trace.length
}
console.log(checks, 'bounded admission decisions checked')
