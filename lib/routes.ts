import countries from '../data/reference/airport-countries.json';
import locations from '../data/reference/airport-locations.json';
import type { Observation } from './telemetry';

export type RouteProvider = 'aviationstack' | 'airlabs';
export type Airport = {
  iata: string | null;
  icao: string | null;
  country: string | null;
  location?: { lat: number; lon: number } | null;
};
function withLocation(value: Airport | null): Airport | null {
  if (!value) return null;
  const coords =
    (locations as Record<string, number[]>)[`iata:${value.iata}`] ??
    (locations as Record<string, number[]>)[`icao:${value.icao}`];
  return { ...value, location: coords ? { lat: coords[0], lon: coords[1] } : null };
}
export type RouteRecord = {
  provider: RouteProvider;
  fetchedAt: number;
  sourceUpdatedAt: number | null;
  callsign: string;
  icao: string | null;
  registration: string | null;
  departure: Airport | null;
  arrival: Airport | null;
  departureAt: number | null;
  arrivalAt: number | null;
  active: boolean;
};
export type RouteResolution = {
  status: 'matched' | 'unknown' | 'conflict';
  australia: 'include' | 'exclude' | 'unknown';
  departure: Airport | null;
  arrival: Airport | null;
  evidence: RouteRecord[];
};
const code = (value: unknown, pattern: RegExp): string | null =>
  typeof value === 'string' && pattern.test(value.trim().toUpperCase())
    ? value.trim().toUpperCase()
    : null;
const numeric = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
// Local airport times without an explicit offset cannot establish a flight window.
const utc = (value: unknown): number | null => {
  if (typeof value !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(value)) return null;
  const time = Date.parse(value) / 1000;
  return Number.isFinite(time) ? time : null;
};
function airport(iataValue: unknown, icaoValue: unknown): Airport | null {
  const iata = code(iataValue, /^[A-Z]{3}$/),
    icao = code(icaoValue, /^[A-Z]{4}$/);
  if (!iata && !icao) return null;
  const a = iata ? (countries.iata as Record<string, string>)[iata] : null;
  const b = icao ? (countries.icao as Record<string, string>)[icao] : null;
  if (a && b && a !== b) throw new Error('Conflicting airport country identifiers');
  return { iata, icao, country: a || b || null };
}

export function parseRoutes(
  provider: RouteProvider,
  payload: unknown,
  callsign: string,
  fetchedAt: number,
): RouteRecord[] {
  const envelope = object(payload);
  if (envelope.error) throw new Error(`${provider} returned an API error`);
  const rows =
    provider === 'airlabs'
      ? envelope.response
        ? [envelope.response]
        : []
      : Array.isArray(envelope.data)
        ? envelope.data
        : [];
  return rows.flatMap((value) => {
    const r = object(value);
    if (!Object.keys(r).length) return [];
    const flight = object(r.flight),
      aircraft = object(r.aircraft);
    // Single-flight queries bind missing response identifiers to the requested ICAO callsign.
    // Active status plus an airframe or UTC-window match is still required below.
    const returned = provider === 'airlabs' ? r.flight_icao : flight.icao;
    if (returned != null && code(returned, /^[A-Z0-9]{2,8}$/) !== callsign) return [];
    const dep = object(r.departure),
      arr = object(r.arrival);
    return [
      {
        provider,
        fetchedAt,
        callsign,
        sourceUpdatedAt: provider === 'airlabs' ? numeric(r.updated) : utc(object(r.live).updated),
        icao:
          code(provider === 'airlabs' ? r.hex : aircraft.icao24, /^[A-F0-9]{6}$/)?.toLowerCase() ??
          null,
        registration: code(
          provider === 'airlabs' ? r.reg_number : aircraft.registration,
          /^[A-Z0-9-]{2,16}$/,
        ),
        departure:
          provider === 'airlabs' ? airport(r.dep_iata, r.dep_icao) : airport(dep.iata, dep.icao),
        arrival:
          provider === 'airlabs' ? airport(r.arr_iata, r.arr_icao) : airport(arr.iata, arr.icao),
        departureAt: provider === 'airlabs' ? numeric(r.dep_time_ts) : utc(dep.scheduled),
        arrivalAt: provider === 'airlabs' ? numeric(r.arr_time_ts) : utc(arr.scheduled),
        active:
          provider === 'airlabs'
            ? ['active', 'en-route'].includes(String(r.status))
            : r.flight_status === 'active',
      },
    ];
  });
}

export function matchesRoute(p: Observation, route: RouteRecord, clock: number): boolean {
  if (!p.callsign || p.callsign !== route.callsign || !route.active) return false;
  if (clock - route.fetchedAt > 1200 || route.fetchedAt > clock + 5) return false;
  if (
    route.sourceUpdatedAt !== null &&
    (route.sourceUpdatedAt > clock + 60 || clock - route.sourceUpdatedAt > 1200)
  )
    return false;
  if (route.icao && route.icao !== p.icao) return false;
  const reg = (s: string) => s.replace(/-/g, '').toUpperCase();
  if (route.registration && p.registration && reg(route.registration) !== reg(p.registration))
    return false;
  const airframe =
    route.icao === p.icao ||
    !!(route.registration && p.registration && reg(route.registration) === reg(p.registration));
  if (
    route.departureAt !== null &&
    route.arrivalAt !== null &&
    (route.arrivalAt <= route.departureAt || route.arrivalAt - route.departureAt > 24 * 3600)
  )
    return false;
  const timed =
    route.departureAt !== null &&
    route.arrivalAt !== null &&
    route.arrivalAt > route.departureAt &&
    route.arrivalAt - route.departureAt <= 24 * 3600 &&
    p.time >= route.departureAt - 1800 &&
    p.time <= route.arrivalAt + 3600;
  // Even an airframe match must not override an explicitly contradictory flight window.
  if (route.departureAt !== null && p.time < route.departureAt - 1800) return false;
  if (route.arrivalAt !== null && p.time > route.arrivalAt + 3600) return false;
  return airframe || timed;
}
function combine(values: (Airport | null)[]): { airport: Airport | null; conflict: boolean } {
  const present = values.filter((v): v is Airport => v !== null);
  for (const key of ['iata', 'icao', 'country'] as const)
    if (new Set(present.map((v) => v[key]).filter(Boolean)).size > 1)
      return { airport: null, conflict: true };
  return {
    airport: present.length
      ? {
          iata: present.find((v) => v.iata)?.iata ?? null,
          icao: present.find((v) => v.icao)?.icao ?? null,
          country: present.find((v) => v.country)?.country ?? null,
        }
      : null,
    conflict: false,
  };
}
export function resolveRoute(
  p: Observation,
  records: RouteRecord[],
  clock: number,
): RouteResolution {
  const evidence = records.filter((r) => matchesRoute(p, r, clock));
  const dep = combine(evidence.map((r) => r.departure)),
    arr = combine(evidence.map((r) => r.arrival));
  if (dep.conflict || arr.conflict)
    return { status: 'conflict', australia: 'unknown', departure: null, arrival: null, evidence };
  const departure = withLocation(dep.airport),
    arrival = withLocation(arr.airport);
  const australia =
    departure?.country === 'AU' || arrival?.country === 'AU'
      ? 'include'
      : departure?.country && arrival?.country
        ? 'exclude'
        : 'unknown';
  return {
    status: evidence.length ? 'matched' : 'unknown',
    australia,
    departure,
    arrival,
    evidence,
  };
}
