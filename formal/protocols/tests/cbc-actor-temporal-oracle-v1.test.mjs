import test from 'node:test';
import assert from 'node:assert/strict';
import {explore} from '../models/cbc-actor-temporal-oracle-v1.mjs';
test('all reachable states for one to four tickets',()=>{for(const n of [1,2,3,4])assert.deepEqual(explore(n).violations,[]);});
test('independent defective event mutations have witnesses',()=>{for(const [m,v] of [['resurrection','sticky-life'],['closed-submit','admission'],['duplicate-ack','ack-once'],['cancel-resurrect','cancel-sticky']])assert.ok(explore(2,m).violations.includes(v),m);});
test('rank strictly decreases on every non-stuttering event and sinks settle',()=>{for(const n of [1,2,3,4]){const result=explore(n);assert.equal(result.initialRank,4*n+2);assert.equal(result.sinks,3**n);assert.deepEqual(result.violations,[]);}});
test('rank catches resurrection, repeated acknowledgement and cancelled work revival',()=>{for(const mutant of ['resurrection','duplicate-ack','cancel-resurrect'])assert.ok(explore(2,mutant).violations.includes('nondecreasing-rank'),mutant);});
