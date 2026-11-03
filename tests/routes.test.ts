import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeLive } from '../lib/telemetry';
import { parseRoutes, resolveRoute, type RouteRecord } from '../lib/routes';
import { RouteEnrichment, routeSettings } from '../server/routes';

const now = Date.parse('2026-11-04T04:00:00Z') / 1000;
const observation = (time = now) =>
  normalizeLive(
    {
      now: time * 1000,
      ac: [
        {
          hex: 'abcdef',
          flight: 'QFA123  ',
          r: 'VH-TEST',
          t: 'A320',
          lat: 1.3,
          lon: 104,
          seen_pos: 0,
          alt_baro: 30000,
          gs: 450,
        },
      ],
    },
    time,
  )[0];
const airlabs = (extra = {}) => ({
  response: {
    flight_icao: 'QFA123',
    hex: 'abcdef',
    status: 'en-route',
    dep_iata: 'SIN',
    arr_iata: 'SYD',
    updated: now,
    ...extra,
  },
});
const aviation = (extra = {}) => ({
  data: [
    {
      flight: { icao: 'QFA123' },
      flight_status: 'active',
      departure: { iata: 'SIN', scheduled: '2026-11-04T01:00:00+00:00' },
      arrival: { iata: 'SYD', scheduled: '2026-11-04T09:00:00+00:00' },
      ...extra,
    },
  ],
});
const route = () => parseRoutes('airlabs', airlabs(), 'QFA123', now)[0];

test('trim ADS-B callsign and match Australian arrival even while overseas', () => {
  const p = observation();
  assert.equal(p.callsign, 'QFA123');
  const result = resolveRoute(p, [route()], now);
  assert.equal(result.australia, 'include');
  assert.equal(result.arrival?.country, 'AU');
  assert.equal(result.departure?.country, 'SG');
  assert.equal(result.evidence[0].sourceUpdatedAt, now);
});
test('exclude Singapore–New Zealand route regardless of Australian location', () => {
  const p = { ...observation(), lat: -30, lon: 140 };
  const r = { ...route(), arrival: { iata: 'AKL', icao: 'NZAA', country: 'NZ' } } as RouteRecord;
  assert.equal(resolveRoute(p, [r], now).australia, 'exclude');
});
test('missing route remains unknown; do not use registration or position as destination', () => {
  assert.equal(resolveRoute(observation(), [], now).australia, 'unknown');
  assert.equal(
    resolveRoute(observation(), [{ ...route(), departure: null, arrival: null }], now).australia,
    'unknown',
  );
});
test('Aviationstack free response can match by callsign and UTC window without aircraft/live objects', () => {
  const records = parseRoutes('aviationstack', aviation(), 'QFA123', now);
  assert.equal(resolveRoute(observation(), records, now).australia, 'include');
});
test('same callsign alone cannot attach stale, future, scheduled or different-aircraft legs', () => {
  for (const change of [
    { fetchedAt: now - 1201 },
    { sourceUpdatedAt: now - 1201 },
    { active: false },
    { icao: '123456' },
    { registration: 'VH-OTHER' },
    { callsign: 'QFA999' },
    { departureAt: now + 7200 },
    { arrivalAt: now - 7200 },
    { icao: null, registration: null, departureAt: null, arrivalAt: null },
  ])
    assert.equal(
      resolveRoute(observation(), [{ ...route(), ...change }], now).status,
      'unknown',
      JSON.stringify(change),
    );
});
test('ambiguous local time and codeshare number cannot establish a join', () => {
  const records = parseRoutes(
    'aviationstack',
    aviation({
      departure: { iata: 'SIN', scheduled: '2026-11-04T01:00:00' },
    }),
    'QFA123',
    now,
  );
  assert.equal(resolveRoute(observation(), records, now).status, 'unknown');
  assert.deepEqual(parseRoutes('airlabs', airlabs({ flight_icao: 'EK123' }), 'QFA123', now), []);
});
test('fill missing fields across providers and retain independent provenance; conflicts fail closed', () => {
  const a = { ...route(), departure: null };
  const b = parseRoutes(
    'aviationstack',
    aviation({ arrival: {}, aircraft: { icao24: 'abcdef' } }),
    'QFA123',
    now,
  )[0];
  const result = resolveRoute(observation(), [a, b], now);
  assert.equal(result.departure?.iata, 'SIN');
  assert.equal(result.arrival?.iata, 'SYD');
  assert.equal(result.evidence.length, 2);
  const conflict = resolveRoute(
    observation(),
    [route(), { ...b, departure: { iata: 'AKL', icao: null, country: 'NZ' } }],
    now,
  );
  assert.equal(conflict.status, 'conflict');
  assert.equal(conflict.australia, 'unknown');
});
test('disabled providers make no calls and unsafe allowance configuration is rejected', async () => {
  assert.deepEqual(routeSettings({ AIRLABS_API_KEY: 'secret' }), {});
  assert.throws(() =>
    routeSettings({
      ROUTE_PROVIDERS_ENABLED: '1',
      AIRLABS_API_KEY: 'secret',
      AIRLABS_REQUEST_ALLOWANCE: '901',
    }),
  );
  const db = new Database(':memory:');
  const service = new RouteEnrichment(db, {}, async () => {
    throw new Error('must not call');
  });
  await service.refresh([observation()], now);
  assert.equal(service.usage(now)[0].used, 0);
  db.close();
});
test('quota survives restart and duplicate collectors; exhausted allowance prevents network calls', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'aircraft-routes-'));
  const filename = path.join(folder, 'quota.sqlite');
  const settings = { airlabs: { key: 'do-not-log', allowance: 1, spacingSeconds: 3600 } };
  let count = 0;
  const request = async () => {
    count++;
    return Response.json(airlabs());
  };
  let db = new Database(filename);
  const service = new RouteEnrichment(db, settings, request);
  const otherDb = new Database(filename);
  await Promise.all([
    service.refresh([observation()], now),
    new RouteEnrichment(otherDb, settings, request).refresh([observation()], now),
  ]);
  assert.equal(count, 1);
  assert.equal(service.resolve(observation(), now).australia, 'include');
  otherDb.close();
  db.close();
  db = new Database(filename);
  const restarted = new RouteEnrichment(db, settings, request);
  await restarted.refresh([observation(now + 86400)], now + 86400);
  assert.equal(count, 1);
  assert.equal(restarted.usage(now + 86400)[0].used, 1);
  assert.equal(restarted.resolve(observation(now + 86400), now + 86400).status, 'unknown');
  db.close();
  fs.rmSync(folder, { recursive: true });
});
test('network failure is counted, logs no credentials, and spacing survives cache misses', async () => {
  const db = new Database(':memory:');
  const logs: unknown[][] = [],
    original = console.error;
  console.error = (...args) => {
    logs.push(args);
  };
  let count = 0;
  try {
    const service = new RouteEnrichment(
      db,
      { airlabs: { key: 'secret-value', allowance: 10, spacingSeconds: 3600 } },
      async () => {
        count++;
        throw new Error('https://example.com/?api_key=secret-value');
      },
    );
    await service.refresh([observation()], now);
    await service.refresh([{ ...observation(now + 10), callsign: 'QFA456' }], now + 10);
    assert.equal(count, 1);
    assert.equal(service.usage(now)[0].used, 1);
    assert.ok(!JSON.stringify(logs).includes('secret-value'));
  } finally {
    console.error = original;
    db.close();
  }
});

test('provider fallback fills a missing endpoint without rewriting real altitude samples', async () => {
  const db = new Database(':memory:');
  const urls: URL[] = [];
  const p = observation();
  const original = JSON.stringify(p);
  const service = new RouteEnrichment(
    db,
    {
      airlabs: { key: 'a-key', allowance: 2, spacingSeconds: 3600 },
      aviationstack: { key: 'b-key', allowance: 2, spacingSeconds: 43200 },
    },
    async (url) => {
      urls.push(new URL(url));
      return Response.json(url.includes('airlabs.co') ? airlabs({ dep_iata: null }) : aviation());
    },
  );
  await service.refresh([p], now);
  assert.equal(urls.length, 2);
  assert.ok(
    urls.every(
      (url) => url.protocol === 'https:' && url.searchParams.get('flight_icao') === 'QFA123',
    ),
  );
  const result = service.resolve(p, now);
  assert.equal(result.departure?.iata, 'SIN');
  assert.equal(result.arrival?.iata, 'SYD');
  assert.equal(result.evidence.length, 2);
  assert.equal(JSON.stringify(p), original);
  assert.equal(
    service.usage(now).reduce((sum, r) => sum + r.used, 0),
    2,
  );
  db.close();
});
test('negative lookup cache prevents repeat requests after global spacing elapses', async () => {
  const db = new Database(':memory:');
  let count = 0;
  const service = new RouteEnrichment(
    db,
    { airlabs: { key: 'key', allowance: 3, spacingSeconds: 3600 } },
    async () => {
      count++;
      return Response.json({ response: null });
    },
  );
  await service.refresh([observation()], now);
  await service.refresh([observation(now + 3601)], now + 3601);
  assert.equal(count, 1);
  await service.refresh([observation(now + 21601)], now + 21601);
  assert.equal(count, 2);
  db.close();
});
test('rolling allowance cannot reset at midnight or the calendar-month boundary', async () => {
  const db = new Database(':memory:');
  let count = 0;
  const service = new RouteEnrichment(
    db,
    { airlabs: { key: 'key', allowance: 1, spacingSeconds: 3600 } },
    async () => {
      count++;
      return Response.json({ response: null });
    },
  );
  const start = Date.parse('2026-11-30T23:00:00Z') / 1000;
  await service.refresh([observation(start)], start);
  await service.refresh([observation(start + 86400)], start + 86400);
  assert.equal(count, 1);
  await service.refresh([observation(start + 31 * 86400 + 1)], start + 31 * 86400 + 1);
  assert.equal(count, 2);
  db.close();
});
test('contradictory airport country identifiers are rejected rather than merged', () => {
  assert.throws(() =>
    parseRoutes('airlabs', airlabs({ arr_iata: 'SYD', arr_icao: 'NZAA' }), 'QFA123', now),
  );
});
