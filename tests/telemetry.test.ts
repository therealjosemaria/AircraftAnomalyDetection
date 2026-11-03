import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import {
  analyze,
  append,
  normalizeLive,
  displayState,
  traceObservations,
  type Observation,
  type Trace,
} from '../lib/telemetry';
import { geoidMetres, estimate } from '../server/terrain';
const base: Observation = {
  icao: 'abcdef',
  registration: 'VH-TEST',
  aircraftType: 'C172',
  time: 0,
  receivedAt: 0,
  lat: -33,
  lon: 151,
  baroFt: 10000,
  geomFt: 10100,
  reportedRateFpm: -500,
  speedKt: 100,
  trackDeg: 90,
  source: 'test',
  positionAge: 0,
  altitudeClock: 'trace',
};
function descent(rate: number, step = 1, length = 70) {
  return Array.from({ length }, (_, i) => ({
    ...base,
    time: i * step,
    receivedAt: i * step,
    baroFt: 20000 + (rate * i * step) / 60,
    reportedRateFpm: rate,
  }));
}
test('fresh positions with very little movement flag an anomaly without altitude', () => {
  const history = Array.from({ length: 25 }, (_, i) => ({
    ...base,
    time: i * 10,
    receivedAt: i * 10,
    baroFt: null,
    geomFt: null,
    reportedRateFpm: null,
  }));
  const result = analyze(history);
  assert.equal(displayState(result), 'context');
  assert.match(result.contextFlags.join(' '), /Low position movement/);
  assert.notEqual(result.state, 'severe');
});
test('a sustained loop flags low net progress without needing altitude', () => {
  const history = Array.from({ length: 25 }, (_, i) => ({
    ...base,
    time: i * 10,
    receivedAt: i * 10,
    lat: -33 + 0.02 * Math.cos((i / 24) * Math.PI * 2),
    lon: 151 + 0.02 * Math.sin((i / 24) * Math.PI * 2),
    baroFt: null,
    geomFt: null,
    reportedRateFpm: null,
  }));
  assert.match(analyze(history).contextFlags.join(' '), /Loitering/);
});
test('ordinary progress and stale positions do not create horizontal flags', () => {
  const history = Array.from({ length: 25 }, (_, i) => ({
    ...base,
    time: i * 10,
    receivedAt: i * 10,
    lon: 151 + i * 0.008,
  }));
  assert.equal(analyze(history).contextFlags.length, 0);
  assert.equal(analyze(history, 1000).contextFlags.length, 0);
});
test('routine descent does not cross an anomaly threshold', () => {
  assert.equal(analyze(descent(-700)).state, 'normal');
});
test('constant altitude and a large turn are not severe descent', () => {
  assert.equal(analyze(descent(0).map((p, i) => ({ ...p, trackDeg: i * 5 }))).state, 'normal');
});
test('extreme sustained descent is detected at a ten second collection cadence', () => {
  assert.equal(analyze(descent(-12000, 10, 10)).state, 'severe');
});
test('vertical-rate field is optional when repeated altitude measurements establish descent', () => {
  assert.equal(
    analyze(descent(-12000).map((p) => ({ ...p, reportedRateFpm: null }))).state,
    'severe',
  );
});
test('a single altitude glitch does not produce severe detection', () => {
  const h = descent(-500);
  h[h.length - 1] = { ...h.at(-1)!, baroFt: 100 };
  assert.notEqual(analyze(h).state, 'severe');
});
test('a reception gap resets the evidence window', () => {
  const h = descent(-12000).slice(0, 5);
  h.push({ ...h.at(-1)!, time: 100, receivedAt: 100 });
  assert.equal(analyze(h).state, 'collecting');
});
test('stale data suspends detection', () => {
  const h = descent(-12000);
  assert.equal(analyze(h, 1000).state, 'stale');
});
test('duplicate and out-of-order observations are not appended', () => {
  const h = descent(-500);
  assert.equal(append(h, h[0]), h);
  assert.equal(append(h, h.at(-1)!), h);
});
test('normalization honors milliseconds, position age, ground state and nullable altitude', () => {
  const result = normalizeLive(
    {
      now: 1700000000000,
      ac: [
        { hex: 'ABCDEF', lat: -33, lon: 151, seen_pos: 2, alt_baro: 10000 },
        { hex: '123456', lat: -33, lon: 151, seen_pos: 1, alt_baro: 'ground' },
      ],
    },
    1700000000,
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].time, 1699999998);
  assert.equal(result[0].icao, 'abcdef');
  assert.equal(result[0].geomFt, null);
});
test('stale provider snapshots are rejected', () => {
  assert.throws(() => normalizeLive({ now: 1700000000000, ac: [] }, 1700000300), /stale/);
});
test('missing GNSS altitude cannot yield a time to ground', async () => {
  const db = new Database(':memory:');
  try {
    const result = await estimate(db, { ...base, geomFt: null }, analyze(descent(-700)));
    assert.equal(result.available, false);
  } finally {
    db.close();
  }
});
test('EGM96 grid has plausible regional undulation and correct sign', async () => {
  const florida = await geoidMetres(26.63, -80.11);
  assert.ok(florida < -15 && florida > -45, `Florida geoid ${florida}`);
  const sydney = await geoidMetres(-33.95, 151.18);
  assert.ok(sydney > 0 && sydney < 60, `Sydney geoid ${sydney}`);
});
test('authentic trace reproduces an extreme descent using only prior observations', () => {
  const trace = JSON.parse(fs.readFileSync('public/data/learjet-2026-11-01.json', 'utf8')) as Trace;
  const points = traceObservations(trace);
  assert.equal(trace.r, 'N722BD');
  assert.equal(trace.t, 'LJ60');
  let first: Observation | undefined;
  for (let i = 0; i < points.length; i++)
    if (analyze(points.slice(0, i + 1)).state === 'severe') {
      first = points[i];
      break;
    }
  assert.ok(first);
  assert.ok(first.time < points.at(-1)!.time);
  assert.ok(first.time > Date.parse('2026-11-01T17:48:00Z') / 1000);
});
