import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closestPass, altitudeMetres, speedKmh, metricDistance } from '../lib/approach';
import type { Observation } from '../lib/telemetry';
const now = 1793758400;
const location = { lat: 0, lon: 0, name: 'control' };
const aircraft = { lat: 0, lon: -0.1, time: now, speedKt: 60, trackDeg: 90 } as Observation;
test('closest pass uses metric speed and accounts for source age', () => {
  const result = closestPass(aircraft, location, now)!;
  assert.ok(result.distanceKm < 0.001);
  assert.ok(Math.abs(result.minutes - 6.004) < 0.01);
  const older = closestPass({ ...aircraft, time: now - 20 }, location, now)!;
  assert.ok(Math.abs(older.minutes - (result.minutes - 1 / 3)) < 0.001);
  const offset = closestPass(aircraft, { ...location, lat: 0.01 }, now)!;
  assert.ok(Math.abs(offset.distanceKm - 1.112) < 0.01);
});
test('moving-away and beyond-horizon paths never imply a future overhead pass', () => {
  const away = closestPass({ ...aircraft, trackDeg: 270 }, location, now)!;
  assert.equal(away.minutes, 0);
  assert.ok(away.distanceKm > 11);
  const distant = closestPass({ ...aircraft, lon: -1 }, location, now)!;
  assert.ok(distant.distanceKm > 90);
  assert.ok(Math.abs(distant.minutes - 10) < 0.001);
});
test('date-line crossing takes the short path; missing or stale data suppresses estimates', () => {
  const result = closestPass(
    { ...aircraft, lon: 179.9, speedKt: 120 },
    { ...location, lon: -179.9 },
    now,
  )!;
  assert.ok(result.distanceKm < 0.001);
  assert.ok(result.minutes > 5 && result.minutes < 7);
  for (const point of [
    { ...aircraft, time: now - 31 },
    { ...aircraft, speedKt: null },
    { ...aircraft, speedKt: 0 },
    { ...aircraft, trackDeg: null },
    { ...aircraft, trackDeg: NaN },
  ])
    assert.equal(closestPass(point, location, now), null);
});
test('metric display conversions do not change raw observation values', () => {
  assert.equal(altitudeMetres(10000), 3048);
  assert.ok(Math.abs(speedKmh(100)! - 185.2) < 1e-9);
  assert.equal(altitudeMetres(null), null);
  assert.equal(metricDistance(0.25), '250 m');
  assert.equal(metricDistance(12.34), '12.3 km');
  assert.equal(aircraft.speedKt, 60);
});
