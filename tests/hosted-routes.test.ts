import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  refreshHostedRoutes,
  routeDue,
  routeAllowance,
  validRouteState,
  routeSummary,
  type HostedRouteState,
  type RouteStateStore,
  type VersionedRoutes,
} from '../server/hosted-routes';
import { normalizeLive } from '../lib/telemetry';
const now = Date.parse('2026-11-04T04:00:00Z') / 1000;
const point = (time = now) =>
  normalizeLive(
    {
      now: time * 1000,
      ac: [
        {
          hex: 'abcdef',
          flight: 'QFA123',
          lat: -33,
          lon: 151,
          seen_pos: 0,
          alt_baro: 10000,
        },
      ],
    },
    time,
  );
class MemoryStore implements RouteStateStore {
  value: VersionedRoutes | null = null;
  writes = 0;
  async read() {
    return structuredClone(this.value);
  }
  async write(state: HostedRouteState, etag: string | null) {
    if ((this.value?.etag ?? null) !== etag) return null;
    this.value = { state: structuredClone(state), etag: String(++this.writes) };
    return structuredClone(this.value);
  }
}
const payload = () =>
  Response.json({
    data: [
      {
        flight: { icao: 'QFA123' },
        flight_status: 'active',
        departure: { iata: 'SIN', scheduled: '2026-11-04T01:00:00Z' },
        arrival: { iata: 'SYD', scheduled: '2026-11-04T09:00:00Z' },
      },
    ],
  });
test('concurrent Vercel instances spend only one reserved request', async () => {
  const store = new MemoryStore();
  let calls = 0;
  const request = async () => {
    calls++;
    assert.equal(store.value!.state.attempts.length, 1);
    return payload();
  };
  await Promise.all(
    Array.from({ length: 20 }, () =>
      refreshHostedRoutes(store, point(), 'secret', now, 90, request),
    ),
  );
  assert.equal(calls, 1);
  assert.equal(store.value?.state.lastResult, 'ok');
  assert.equal(store.value?.state.records[0].arrival?.country, 'AU');
});
test('a restarted instance and a cache miss cannot bypass spacing or lower allowance', async () => {
  const store = new MemoryStore();
  let calls = 0;
  const request = async () => {
    calls++;
    return payload();
  };
  await refreshHostedRoutes(store, point(), 'secret', now, 90, request);
  await refreshHostedRoutes(store, point(now + 60), 'secret', now + 60, 90, request);
  await refreshHostedRoutes(store, point(now + 86400), 'secret', now + 86400, 1, request);
  assert.equal(calls, 1);
  assert.equal(routeSummary(store.value!.state, now + 86400, 1).status, 'budget-exhausted');
});
test('storage read/write failures prevent provider calls', async () => {
  let calls = 0;
  const request = async () => {
    calls++;
    return payload();
  };
  const brokenRead: RouteStateStore = {
    read: async () => {
      throw new Error('storage down');
    },
    write: async () => null,
  };
  await assert.rejects(refreshHostedRoutes(brokenRead, point(), 'secret', now, 90, request));
  const brokenWrite: RouteStateStore = {
    read: async () => null,
    write: async () => {
      throw new Error('storage down');
    },
  };
  await assert.rejects(refreshHostedRoutes(brokenWrite, point(), 'secret', now, 90, request));
  assert.equal(calls, 0);
});
test('provider failures and process-crash reservations remain counted', async () => {
  const store = new MemoryStore();
  await refreshHostedRoutes(store, point(), 'secret', now, 90, async () => {
    throw new Error('secret url');
  });
  assert.equal(store.value?.state.lastResult, 'unavailable');
  assert.equal(store.value?.state.attempts.length, 1);
  assert.equal(routeDue({ ...store.value!.state, lastResult: 'reserved' }, now + 100, 90), false);
});
test('calendar boundaries and clock rollback do not reset the rolling limit', () => {
  const state: HostedRouteState = {
    version: 1,
    attempts: [now],
    records: [],
    lastResult: 'reserved',
  };
  assert.equal(routeDue(state, now - 60, 90), false);
  assert.equal(routeDue(state, now + 86400, 1), false);
  assert.equal(routeDue(state, now + 31 * 86400 + 1, 1), true);
  assert.equal(routeAllowance(undefined), 90);
  assert.throws(() => routeAllowance('101'));
  assert.throws(() => routeAllowance('-1'));
  assert.equal(validRouteState({ ...state, attempts: ['yesterday'] }), false);
  assert.equal(validRouteState(state), true);
});
test('no fresh callsign means no provider request or durable mutation', async () => {
  const store = new MemoryStore();
  let calls = 0;
  await refreshHostedRoutes(store, point(now - 60), 'secret', now, 90, async () => {
    calls++;
    return payload();
  });
  assert.equal(calls, 0);
  assert.equal(store.value, null);
});

test('AirLabs uses an independent store and a one-hour interval without resetting Aviationstack usage', async () => {
  const aviation = new MemoryStore(),
    airlabs = new MemoryStore();
  let aviationCalls = 0,
    airlabsCalls = 0;
  await refreshHostedRoutes(aviation, point(), 'key', now, 90, async () => {
    aviationCalls++;
    return payload();
  });
  const airRequest = async (url: string) => {
    airlabsCalls++;
    assert.equal(new URL(url).hostname, 'airlabs.co');
    return Response.json({
      response: {
        flight_icao: 'QFA123',
        hex: 'abcdef',
        status: 'en-route',
        dep_iata: 'SIN',
        arr_iata: 'SYD',
        updated: now,
      },
    });
  };
  await Promise.all(
    Array.from({ length: 10 }, () =>
      refreshHostedRoutes(airlabs, point(), 'key', now, 900, airRequest, 'airlabs'),
    ),
  );
  assert.equal(airlabsCalls, 1);
  assert.equal(aviationCalls, 1);
  assert.equal(airlabs.value?.state.records[0].provider, 'airlabs');
  assert.equal(routeDue(airlabs.value!.state, now + 3599, 900, 'airlabs'), false);
  assert.equal(routeDue(airlabs.value!.state, now + 3601, 900, 'airlabs'), true);
  assert.equal(routeDue(aviation.value!.state, now + 3601, 90), false);
});
