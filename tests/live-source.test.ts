import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchLiveObservations } from '../server/live-source';
const now = 1793758400;
const body = (time = now) => ({
  now: time * 1000,
  ac: [{ hex: 'abcdef', lat: -33.87, lon: 151.21, seen_pos: 0, alt_baro: 10000 }],
});
test('stale cached response triggers one uncached fresh request', async () => {
  const options: RequestInit[] = [];
  const points = await fetchLiveObservations(
    async (_url, init) => {
      options.push(init);
      return Response.json(body(options.length === 1 ? now - 200 : now));
    },
    () => now,
  );
  assert.equal(points.length, 1);
  assert.equal(options.length, 2);
  assert.equal(options[1].cache, 'no-store');
  assert.equal(points[0].time, now);
});
test('connection failure recovers with one fresh request', async () => {
  let calls = 0;
  const points = await fetchLiveObservations(
    async () => {
      if (++calls === 1) throw new Error('timeout');
      return Response.json(body());
    },
    () => now,
  );
  assert.equal(calls, 2);
  assert.equal(points.length, 1);
});
test('rate limiting is honored without an immediate retry', async () => {
  let calls = 0;
  await assert.rejects(
    fetchLiveObservations(
      async () => {
        calls++;
        return new Response('', { status: 429, headers: { 'Retry-After': '90' } });
      },
      () => now,
    ),
    (e) => e instanceof Error && 'retryAfter' in e && e.retryAfter === '90',
  );
  assert.equal(calls, 1);
});
test('persistent failures stop after two attempts and never return stale points', async () => {
  let calls = 0;
  await assert.rejects(
    fetchLiveObservations(
      async () => {
        calls++;
        return Response.json(body(now - 200));
      },
      () => now,
    ),
  );
  assert.equal(calls, 2);
});

test('Nearby overrides geography/type scope and refreshes snapshots older than thirty seconds', async () => {
  let calls = 0;
  const points = await fetchLiveObservations(
    async (url) => {
      assert.equal(url, 'https://example.test/geographic-feed');
      const payload = body(++calls === 1 ? now - 40 : now);
      payload.ac[0].lat = 51.5;
      return Response.json(payload);
    },
    () => now,
    { source: 'https://example.test/geographic-feed', filter: () => true, maxSnapshotAge: 30 },
  );
  assert.equal(calls, 2);
  assert.equal(points.length, 1);
  assert.equal(points[0].lat, 51.5);
  assert.equal(points[0].time, now);
});
