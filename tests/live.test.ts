import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeLive } from '../lib/live';
import { normalizeLive, analyze, type Observation } from '../lib/telemetry';
const at = (time: number, alt: number) =>
  normalizeLive(
    {
      now: time * 1000,
      ac: [
        {
          hex: 'abcdef',
          r: 'VH-TEST',
          t: 'C172',
          lat: -33.9,
          lon: 151.1,
          seen_pos: 0,
          alt_baro: alt,
          gs: 100,
          track: 180,
        },
      ],
    },
    time,
  )[0];
const packet = (p: Observation) => [
  {
    observation: p,
    history: [p],
    analysis: analyze([p]),
    classification: 'General aviation candidate',
  },
];
test('successive stateless snapshots accumulate actual measurements', () => {
  const history = new Map<string, Observation[]>();
  let result = mergeLive(history, packet(at(1700000000, 10000)), 1700000000);
  result = mergeLive(history, packet(at(1700000010, 9900)), 1700000010);
  result = mergeLive(history, packet(at(1700000020, 9800)), 1700000020);
  assert.equal(result[0].history.length, 3);
  assert.equal(result[0].analysis.state, 'normal');
  assert.ok(Math.abs(result[0].analysis.rateFpm! + 600) < 1);
});
test('cached duplicate snapshots add no synthetic evidence', () => {
  const history = new Map<string, Observation[]>(),
    p = at(1700000000, 10000);
  mergeLive(history, packet(p), 1700000000);
  const result = mergeLive(history, packet(p), 1700000010);
  assert.equal(result[0].history.length, 1);
  assert.equal(result[0].analysis.state, 'collecting');
});
test('missing aircraft becomes stale then expires from the session', () => {
  const history = new Map<string, Observation[]>(),
    p = at(1700000000, 10000);
  mergeLive(history, packet(p), 1700000000);
  assert.equal(mergeLive(history, [], 1700000040)[0].analysis.state, 'stale');
  assert.equal(mergeLive(history, [], 1700000601).length, 0);
});
