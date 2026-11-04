import { parseRoutes, resolveRoute, type RouteRecord, type RouteProvider } from '../lib/routes';
import type { Observation } from '../lib/telemetry';

export const ROUTE_WINDOW = 31 * 86400;
export const ROUTE_SPACING = 12 * 3600;
export type HostedRouteState = {
  version: 1;
  attempts: number[];
  records: RouteRecord[];
  lastResult: 'reserved' | 'ok' | 'unavailable';
  responseStatus?: number | null;
  errorCode?: string | null;
};
export type VersionedRoutes = { state: HostedRouteState; etag: string };
export interface RouteStateStore {
  read(): Promise<VersionedRoutes | null>;
  write(state: HostedRouteState, etag: string | null): Promise<VersionedRoutes | null>;
}
export function routeAllowance(
  value: string | undefined,
  provider: RouteProvider = 'aviationstack',
): number {
  const maximum = provider === 'airlabs' ? 900 : 90;
  const n = Number(value ?? maximum);
  if (!Number.isInteger(n) || n < 0 || n > maximum)
    throw new Error('Invalid Aviationstack allowance');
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
        ['aviationstack', 'airlabs'].includes(r.provider) &&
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
export function routeDue(
  state: HostedRouteState | null,
  now: number,
  allowance: number,
  provider: RouteProvider = 'aviationstack',
) {
  const attempts = state?.attempts.filter((t) => t > now - ROUTE_WINDOW) ?? [];
  const latest = Math.max(...attempts, -Infinity);
  return (
    attempts.length < allowance && now - latest >= (provider === 'airlabs' ? 3600 : ROUTE_SPACING)
  );
}
export function routeSummary(
  state: HostedRouteState | null,
  now: number,
  allowance: number,
  provider: RouteProvider = 'aviationstack',
) {
  const attempts = state?.attempts.filter((t) => t > now - ROUTE_WINDOW) ?? [];
  return {
    provider,
    status: attempts.length >= allowance ? 'budget-exhausted' : (state?.lastResult ?? 'ready'),
    used: attempts.length,
    allowance,
    rollingDays: 31,
    responseStatus: state?.responseStatus ?? null,
    errorCode: state?.errorCode ?? null,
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
  provider: RouteProvider = 'aviationstack',
): Promise<VersionedRoutes | null> {
  const current = await store.read();
  if (!routeDue(current?.state ?? null, now, allowance, provider)) return current;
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
  const url = new URL(
    provider === 'airlabs'
      ? 'https://airlabs.co/api/v9/flight'
      : 'https://api.aviationstack.com/v1/flights',
  );
  url.searchParams.set(provider === 'airlabs' ? 'api_key' : 'access_key', key);
  url.searchParams.set('flight_icao', point.callsign!);
  if (provider === 'aviationstack') url.searchParams.set('flight_status', 'active');
  let records: RouteRecord[] = [],
    lastResult: HostedRouteState['lastResult'] = 'unavailable';
  let responseStatus: number | null = null,
    errorCode: string | null = null;
  try {
    const response = await request(url.href);
    responseStatus = response.status;
    if (response.ok) {
      const payload = await response.json();
      const code = payload?.error?.code ?? payload?.error?.type;
      if (code != null && /^[a-zA-Z0-9_-]{1,64}$/.test(String(code))) errorCode = String(code);
      records = parseRoutes(provider, payload, point.callsign!, now);
      lastResult = 'ok';
    }
  } catch {
    // Do not expose transport errors, because request URLs contain the API key.
  }
  const finished: HostedRouteState = {
    ...reserved,
    records,
    lastResult,
    responseStatus,
    errorCode,
  };
  return (await store.write(finished, lease.etag)) ?? lease;
}
export function attachRoutes(points: Observation[], state: HostedRouteState | null, now: number) {
  return points.map((observation) => ({
    observation,
    route: resolveRoute(observation, state?.records ?? [], now),
  }));
}
