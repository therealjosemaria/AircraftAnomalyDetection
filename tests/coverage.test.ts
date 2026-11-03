import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inCoverage, LIVE_SOURCE } from '../lib/coverage';
test('coverage includes major Australian, NZ and Southeast Asian locations', () => {
  for (const [lat, lon] of [
    [-33.87, 151.2],
    [-31.95, 115.86],
    [-42.88, 147.33],
    [-36.85, 174.76],
    [-43.53, 172.63],
    [-43.95, -176.55],
    [1.35, 103.82],
    [13.75, 100.5],
    [-6.2, 106.8],
    [14.6, 120.98],
  ])
    assert.ok(inCoverage({ lat, lon }));
});
test('coverage excludes unrelated continents', () => {
  for (const [lat, lon] of [
    [51.5, -0.1],
    [40.7, -74],
    [35.7, 139.7],
  ])
    assert.equal(inCoverage({ lat, lon }), false);
});
test('one batch query preserves the GA and business jet scope', () => {
  assert.ok(LIVE_SOURCE.includes('C172'));
  assert.ok(LIVE_SOURCE.includes('LJ60'));
  assert.ok(!LIVE_SOURCE.includes('B738'));
});
