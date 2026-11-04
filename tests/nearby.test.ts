import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  recordMinute,
  summarizeNearby,
  nearbyAircraft,
  distanceKm,
  validCoordinates,
  emptyNearbyHistory,
  NEARBY_RADIUS_KM,
  NEARBY_QUERY_NM,
  MAX_TRACK_POINTS,
  validNearbyScope,
  validNearbyRadius,
  type NearbyHistory,
} from '../lib/nearby';
import { normalizeLive } from '../lib/telemetry';
const now = 1793758400;
test('50 km circle includes its boundary, rejects outside/stale positions and requests enough nautical miles', () => {
  const latAt = (km: number) => ((km / 6371) * 180) / Math.PI;
  const rows = normalizeLive(
    {
      now: now * 1000,
      ac: [
        { hex: 'abcdef', lat: latAt(49.999), lon: 0, seen_pos: 0, alt_baro: 1000 },
        { hex: '123456', lat: latAt(50.001), lon: 0, seen_pos: 0, alt_baro: 1000 },
        { hex: 'aabbcc', lat: latAt(25), lon: 0, seen_pos: 0, alt_baro: 1000 },
      ],
    },
    now,
  );
  const place = { lat: 0, lon: 0, name: 'control' };
  assert.deepEqual(
    nearbyAircraft(rows, place, now).map((p) => p.icao),
    ['abcdef', 'aabbcc'],
  );
  assert.equal(nearbyAircraft(rows, place, now + 31).length, 0);
  assert.ok(NEARBY_QUERY_NM * 1.852 > NEARBY_RADIUS_KM);
  assert.ok(Math.abs(distanceKm(rows[0], place) - 49.999) < 1e-6);
  assert.equal(validCoordinates(NaN, 151), false);
});
test('new radius scope cannot treat old one-kilometre observations as a 50 km baseline', () => {
  assert.equal(validNearbyScope(emptyNearbyHistory()), true);
  assert.equal(validNearbyScope({ version: 1, records: [] } as unknown as NearbyHistory), false);
  const oldScope = { ...emptyNearbyHistory(), radiusKm: 1 };
  assert.equal(validNearbyScope(oldScope, 50), false);
  assert.equal(validNearbyScope(oldScope, 1), true);
  const smaller = recordMinute(emptyNearbyHistory(5), [], now);
  assert.equal(smaller.radiusKm, 5);
  for (const radius of [0, 51, 1.5, NaN, '5', null]) {
    assert.equal(validNearbyRadius(radius), false);
    assert.throws(() => emptyNearbyHistory(radius as number), /radius/);
  }
});
test('seven-day record expires older minutes and deduplicates samples by aircraft', () => {
  const h: NearbyHistory = {
    version: 2,
    radiusKm: NEARBY_RADIUS_KM,
    records: [{ minute: Math.floor((now - 8 * 86400) / 60), aircraft: ['old'] }],
  };
  const p = { icao: 'abcdef' } as Parameters<typeof recordMinute>[1][number];
  const next = recordMinute(recordMinute(h, [p], now), [p], now);
  assert.equal(next.records.length, 1);
  assert.equal(summarizeNearby(next, now).recordedAircraft, 1);
  assert.equal(summarizeNearby(next, now).forecast, null);
});
test('six-hour estimate requires three sufficiently observed matching windows; gaps are not zeros', () => {
  const h: NearbyHistory = { version: 2, radiusKm: NEARBY_RADIUS_KM, records: [] };
  const aligned = Math.floor(now / 60) * 60;
  for (let day = 1; day <= 3; day++)
    for (let minute = 0; minute < 360; minute++)
      h.records.push({
        minute: (aligned - day * 86400) / 60 + minute,
        aircraft: minute % 20 === 0 ? Array.from({ length: day }, (_, i) => `plane${i}`) : [],
      });
  const summary = summarizeNearby(h, aligned);
  assert.deepEqual(summary.forecast, { count: 2, low: 1, high: 3, referenceWindows: 3 });
  h.records = h.records.filter(
    (r) => r.minute < (aligned - 3 * 86400) / 60 || r.minute >= (aligned - 3 * 86400) / 60 + 50,
  );
  assert.equal(summarizeNearby(h, aligned).forecast, null);
});

test('recorded map segments preserve source points, break gaps, and never join different aircraft', async () => {
  const { recordedTracks } = await import('../lib/nearby');
  const minute = Math.floor(now / 60),
    t = minute * 60;
  const sample = (
    icao: string,
    time: number,
    lat: number,
  ): import('../lib/nearby').NearbySample => [
    icao,
    time,
    lat,
    151.21,
    1000,
    'QA-TEST',
    'C172',
    'synthetic-control',
  ];
  const h: NearbyHistory = {
    version: 2,
    radiusKm: NEARBY_RADIUS_KM,
    records: [
      {
        minute,
        aircraft: ['abcdef'],
        points: [
          sample('abcdef', t - 180, -33.87),
          sample('abcdef', t - 120, -33.871),
          sample('123456', t - 120, -33.872),
          sample('abcdef', t - 120, -33.871),
          sample('abcdef', t, -33.873),
        ],
      },
    ],
  };
  const result = recordedTracks(h, now, 24);
  assert.equal(result.tracks.length, 3);
  assert.equal(result.tracks[0].points.length, 2);
  assert.equal(result.tracks[0].points[0][1], t - 180);
  assert.equal(result.tracks[0].points[0][7], 'synthetic-control');
  assert.equal(result.tracks[2].points.length, 1);
  assert.equal(recordedTracks(h, now + 8 * 86400, 168).tracks.length, 0);
});

test('GUMWHEEL address display preserves units, source labels and coordinates', async () => {
  const { compactAddressLabel } = await import('../lib/address-label');
  const pin = {
    latitude: -33.87,
    longitude: 151.21,
    label: 'Unit 4, 12 Smith Street, Sydney NSW 2000, Australia',
    countryCode: 'au',
  };
  assert.equal(compactAddressLabel(pin), 'Unit 4, 12 Smith Street, Sydney');
  assert.equal(pin.label, 'Unit 4, 12 Smith Street, Sydney NSW 2000, Australia');
  assert.equal(pin.latitude, -33.87);
  assert.equal(
    compactAddressLabel({
      ...pin,
      label: '10 Example Street, Auckland, New Zealand',
      countryCode: 'nz',
    }),
    '10 Example Street, Auckland, New Zealand',
  );
  assert.equal(
    compactAddressLabel({ latitude: -33.87, longitude: 151.21 }),
    '-33.87000, 151.21000',
  );
});

test('bounded geometry preserves seven-day count evidence and marks incomplete track periods', async () => {
  const { recordedTracks } = await import('../lib/nearby');
  const points = Array.from(
    { length: MAX_TRACK_POINTS + 2 },
    (_, i) =>
      [
        `id${i}`,
        now - 60,
        0,
        0,
        1000,
        null,
        null,
        'synthetic-control',
      ] as import('../lib/nearby').NearbySample,
  );
  const h: NearbyHistory = {
    ...emptyNearbyHistory(),
    records: [{ minute: Math.floor((now - 60) / 60), aircraft: points.map((p) => p[0]), points }],
  };
  const next = recordMinute(h, [], now);
  assert.equal(next.records.flatMap((r) => r.points ?? []).length, MAX_TRACK_POINTS);
  assert.equal(summarizeNearby(next, now).recordedAircraft, MAX_TRACK_POINTS + 2);
  assert.equal(recordedTracks(next, now, 24).truncated, true);
  assert.equal(summarizeNearby(next, now).forecast, null);
});

test('smaller radii filter the same 50 km snapshot without confusing histories', () => {
  const rows = normalizeLive(
    {
      now: now * 1000,
      ac: [
        { hex: 'abcdef', lat: 0, lon: 0.01, seen_pos: 0, alt_baro: 1000 },
        { hex: '123456', lat: 0, lon: 0.2, seen_pos: 0, alt_baro: 1000 },
      ],
    },
    now,
  );
  const place = { lat: 0, lon: 0, name: 'control' };
  assert.equal(nearbyAircraft(rows, place, now, 50).length, 2);
  assert.equal(nearbyAircraft(rows, place, now, 5).length, 1);
  const smaller = recordMinute(emptyNearbyHistory(5), nearbyAircraft(rows, place, now, 5), now);
  assert.equal(summarizeNearby(smaller, now).recordedAircraft, 1);
  assert.equal(validNearbyScope(smaller, 50), false);
});
