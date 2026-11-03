import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approximateRoute, AUSTRALIA_BOUNDS, mapLongitude } from '../lib/map-route';
import { parseRoutes, resolveRoute, type RouteResolution } from '../lib/routes';
import { normalizeLive } from '../lib/telemetry';
const context = (a: [number, number], b: [number, number]): RouteResolution => ({
  status: 'matched',
  australia: 'include',
  evidence: [],
  departure: { iata: 'SYD', icao: null, country: 'AU', location: { lat: a[0], lon: a[1] } },
  arrival: { iata: 'MEL', icao: null, country: 'AU', location: { lat: b[0], lon: b[1] } },
});
test('default viewport covers mainland Australia and Tasmania without global longitude span', () => {
  const [southwest, northeast] = AUSTRALIA_BOUNDS;
  for (const [lat, lon] of [
    [-33.9, 151.2],
    [-31.95, 115.9],
    [-12.4, 130.8],
    [-42.9, 147.3],
  ]) {
    assert.ok(
      lat >= southwest[0] && lat <= northeast[0] && lon >= southwest[1] && lon <= northeast[1],
    );
  }
  assert.ok(northeast[1] - southwest[1] < 45);
});
test('great-circle preview preserves genuine airport endpoints and uses finite intermediate coordinates', () => {
  const a: [number, number] = [-33.9461, 151.177],
    b: [number, number] = [-37.6733, 144.843];
  const points = approximateRoute(context(a, b))!;
  assert.equal(points.length, 65);
  for (let k = 0; k < 2; k++) {
    assert.ok(Math.abs(points[0][k] - a[k]) < 1e-8);
    assert.ok(Math.abs(points.at(-1)![k] - b[k]) < 1e-8);
  }
  assert.ok(points.every((p) => p.every(Number.isFinite)));
});
test('Pacific route crosses the date line continuously rather than spanning the globe', () => {
  const points = approximateRoute(context([-33.9461, 151.177], [33.9425, -118.4081]))!;
  assert.ok(Math.max(...points.map((p) => p[1])) - Math.min(...points.map((p) => p[1])) < 100);
  for (let i = 1; i < points.length; i++) assert.ok(Math.abs(points[i][1] - points[i - 1][1]) < 5);
  assert.equal(mapLongitude(-175), 185);
});
test('unknown, conflicting, missing, invalid or ambiguous endpoints never fabricate a route', () => {
  const route = context([-33, 151], [-37, 145]);
  for (const status of ['unknown', 'conflict'] as const)
    assert.equal(approximateRoute({ ...route, status }), null);
  assert.equal(approximateRoute({ ...route, arrival: null }), null);
  assert.equal(approximateRoute(context([91, 151], [-37, 145])), null);
  assert.equal(approximateRoute(context([0, 0], [0, 180])), null);
  assert.equal(approximateRoute(context([0, 0], [0, 0])), null);
});
test('matching route codes receive reference coordinates without creating aircraft observations', () => {
  const time = Date.parse('2026-11-04T04:00:00Z') / 1000;
  const p = normalizeLive(
    {
      now: time * 1000,
      ac: [{ hex: 'abcdef', flight: 'QFA123', lat: -34, lon: 150, seen_pos: 0, alt_baro: 10000 }],
    },
    time,
  )[0];
  const snapshot = JSON.stringify(p);
  const records = parseRoutes(
    'aviationstack',
    {
      data: [
        {
          flight: { icao: 'QFA123' },
          flight_status: 'active',
          departure: { iata: 'SYD', scheduled: '2026-11-04T03:00:00Z' },
          arrival: { iata: 'MEL', scheduled: '2026-11-04T05:00:00Z' },
        },
      ],
    },
    'QFA123',
    time,
  );
  const route = resolveRoute(p, records, time);
  assert.ok(Math.abs(route.departure!.location!.lat + 33.95) < 0.05);
  assert.ok(Math.abs(route.arrival!.location!.lon - 144.84) < 0.05);
  assert.ok(approximateRoute(route));
  assert.equal(JSON.stringify(p), snapshot);
});
