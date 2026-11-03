import { parseRoutes, resolveRoute, type RouteRecord } from '../lib/routes';
import type { Observation } from '../lib/telemetry';

export const ROUTE_WINDOW = 31 * 86400;
export const ROUTE_SPACING = 12 * 3600;
export type HostedRouteState = {
  version: 1;
  attempts: number[];
  records: RouteRecord[];
  lastResult: 'reserved' | 'ok' | 'unavailable';
};
export type VersionedRoutes = { state: HostedRouteState; etag: string };
export interface RouteStateStore {
  read(): Promise<VersionedRoutes | null>;
  write(state: HostedRouteState, etag: string | null): Promise<VersionedRoutes | null>;
}
export function routeAllowance(value: string | undefined): number {
  const n = Number(value ?? 90);
  if (!Number.isInteger(n) || n < 0 || n > 90) throw new Error('Invalid Aviationstack allowance');
  return n;
}
export function validRouteState(value: unknown): value is HostedRouteState {
  if (!value || typeof value !== 'object') return false;
  const s = value as HostedRouteState;
  const nullableString = (v: unknown) => v === null || typeof v === 'string';
  const nullableTime = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v));
  const airport = (v: unknown) =>
    v === null ||
    (!!v &&
      typeof v === 'object' &&
      ['iata', 'icao', 'country'].every((key) =>
        nullableString((v as Record<string, unknown>)[key]),
      ));
  return (
    s.version === 1 &&
    Array.isArray(s.attempts) &&
    s.attempts.length <= 1000 &&
    s.attempts.every((t) => Number.isFinite(t) && t > 0) &&
    Array.isArray(s.records) &&
    s.records.length <= 1000 &&
    s.records.every(
      (r) =>
        !!r &&
        r.provider === 'aviationstack' &&
        typeof r.callsign === 'string' &&
        Number.isFinite(r.fetchedAt) &&
        typeof r.active === 'boolean' &&
        nullableTime(r.sourceUpdatedAt) &&
        nullableString(r.icao) &&
        nullableString(r.registration) &&
        nullableTime(r.departureAt) &&
        nullableTime(r.arrivalAt) &&
        airport(r.departure) &&
        airport(r.arrival),
    ) &&
    ['reserved', 'ok', 'unavailable'].includes(s.lastResult)
  );
}
export function routeDue(state: HostedRouteState | null, now: number, allowance: number) {
  const attempts = state?.attempts.filter((t) => t > now - ROUTE_WINDOW) ?? [];
  const latest = Math.max(...attempts, -Infinity);
  return attempts.length < allowance && now - latest >= ROUTE_SPACING;
}
export function routeSummary(state: HostedRouteState | null, now: number, allowance: number) {
  const attempts = state?.attempts.filter((t) => t > now - ROUTE_WINDOW) ?? [];
  return {
    provider: 'aviationstack',
    status: attempts.length >= allowance ? 'budget-exhausted' : (state?.lastResult ?? 'ready'),
    used: attempts.length,
    allowance,
    rollingDays: 31,
    lastAttempt: attempts.length ? Math.max(...attempts) : null,
  };
}

// Reads used for authorization must be uncached; only the conditional write winner may call the API.
export async function refreshHostedRoutes(
  store: RouteStateStore,
  points: Observation[],
  key: string,
  now: number,
  allowance: number,
  request: (url: string) => Promise<Response>,
): Promise<VersionedRoutes | null> {
  const current = await store.read();
  if (!routeDue(current?.state ?? null, now, allowance)) return current;
  const point = points.find(
    (p) =>
      p.callsign && /^[A-Z0-9]{2,8}$/.test(p.callsign) && now - p.time <= 30 && p.time <= now + 5,
  );
  if (!point) return current;
  const reserved: HostedRouteState = {
    version: 1,
    attempts: [...(current?.state.attempts.filter((t) => t > now - ROUTE_WINDOW) ?? []), now],
    records: current?.state.records.filter((r) => now - r.fetchedAt <= 1200) ?? [],
    lastResult: 'reserved',
  };
  const lease = await store.write(reserved, current?.etag ?? null);
  if (!lease) return store.read();
  const url = new URL('https://api.aviationstack.com/v1/flights');
  url.searchParams.set('access_key', key);
  url.searchParams.set('flight_icao', point.callsign!);
  url.searchParams.set('flight_status', 'active');
  let records: RouteRecord[] = [],
    lastResult: HostedRouteState['lastResult'] = 'unavailable';
  try {
    const response = await request(url.href);
    if (response.ok) {
      records = parseRoutes('aviationstack', await response.json(), point.callsign!, now);
      lastResult = 'ok';
    }
  } catch {
    // Do not expose transport errors, because request URLs contain the API key.
  }
  const finished: HostedRouteState = { ...reserved, records, lastResult };
  return (await store.write(finished, lease.etag)) ?? lease;
}
export function attachRoutes(points: Observation[], state: HostedRouteState | null, now: number) {
  return points.map((observation) => ({
    observation,
    route: resolveRoute(observation, state?.records ?? [], now),
  }));
}
