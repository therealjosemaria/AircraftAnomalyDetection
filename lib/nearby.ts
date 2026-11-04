import type { Observation } from './telemetry';
export type Place = { lat: number; lon: number; name: string; countryCode?: string };
export type NearbySample = [
  string,
  number,
  number,
  number,
  number | null,
  string | null,
  string | null,
  string,
];
export type NearbyRecord = { minute: number; aircraft: string[]; points?: NearbySample[] };
export const NEARBY_RADIUS_KM = 50;
// Provider radius is nautical miles; add a margin for rounded query coordinates.
export const NEARBY_QUERY_NM = Math.ceil(NEARBY_RADIUS_KM / 1.852) + 1;
export const MAX_TRACK_POINTS = 10000;
export type NearbyHistory = {
  version: 2;
  radiusKm: number;
  records: NearbyRecord[];
  trackCutoffTime?: number;
};
export function validNearbyRadius(radius: unknown): radius is number {
  return (
    typeof radius === 'number' &&
    Number.isInteger(radius) &&
    radius >= 1 &&
    radius <= NEARBY_RADIUS_KM
  );
}
export function emptyNearbyHistory(radiusKm = NEARBY_RADIUS_KM): NearbyHistory {
  if (!validNearbyRadius(radiusKm)) throw new Error('Invalid nearby radius');
  return { version: 2, radiusKm, records: [] };
}
export function validNearbyScope(value: NearbyHistory, expectedRadius = value.radiusKm) {
  return (
    value.version === 2 &&
    validNearbyRadius(value.radiusKm) &&
    value.radiusKm === expectedRadius &&
    Array.isArray(value.records)
  );
}
export const WEEK = 7 * 86400;
export function validCoordinates(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 85 &&
    Math.abs(lon) <= 180
  );
}
export function distanceKm(a: Pick<Place, 'lat' | 'lon'>, b: Pick<Place, 'lat' | 'lon'>): number {
  const rad = Math.PI / 180,
    x = (b.lat - a.lat) * rad,
    y = (b.lon - a.lon) * rad;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.min(
          1,
          Math.sin(x / 2) ** 2 +
            Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(y / 2) ** 2,
        ),
      ),
    )
  );
}
export function nearbyAircraft(
  points: Observation[],
  place: Place,
  now: number,
  radiusKm = NEARBY_RADIUS_KM,
) {
  if (!validNearbyRadius(radiusKm)) throw new Error('Invalid nearby radius');
  return points.filter(
    (p) => now - p.time <= 30 && p.time <= now + 5 && distanceKm(p, place) <= radiusKm,
  );
}
export function recordMinute(
  history: NearbyHistory,
  points: Observation[],
  now: number,
): NearbyHistory {
  if (!validNearbyScope(history)) throw new Error('Invalid nearby history scope');
  const minute = Math.floor(now / 60),
    records = history.records.filter((r) => r.minute * 60 > now - WEEK);
  const existing = records.find((r) => r.minute === minute);
  if (existing)
    existing.aircraft = [...new Set([...existing.aircraft, ...points.map((p) => p.icao)])];
  else
    records.push({
      minute,
      aircraft: [...new Set(points.map((p) => p.icao))],
      points: points.map((p) => [
        p.icao,
        p.time,
        p.lat,
        p.lon,
        p.baroFt,
        p.registration,
        p.aircraftType,
        p.source,
      ]),
    });
  // Bound stored geometry to the same latest-point limit already used by the map API.
  // Minute-level aircraft IDs remain for seven-day statistics and baseline coverage.
  const samples = records.flatMap((r) => r.points ?? []).sort((a, b) => a[1] - b[1]);
  let trackCutoffTime = history.trackCutoffTime;
  if (samples.length > MAX_TRACK_POINTS) {
    const removed = samples.length - MAX_TRACK_POINTS;
    trackCutoffTime = Math.max(trackCutoffTime ?? -Infinity, samples[removed - 1][1]);
    const retained = new Set(samples.slice(-MAX_TRACK_POINTS));
    for (const r of records) if (r.points) r.points = r.points.filter((p) => retained.has(p));
  }
  return {
    version: 2,
    radiusKm: history.radiusKm,
    records,
    ...(trackCutoffTime === undefined ? {} : { trackCutoffTime }),
  };
}
export function summarizeNearby(history: NearbyHistory, now: number) {
  if (!validNearbyScope(history)) throw new Error('Invalid nearby history scope');
  const records = history.records.filter((r) => r.minute * 60 > now - WEEK && r.minute * 60 <= now);
  const unique = (rows: NearbyRecord[]) => new Set(rows.flatMap((r) => r.aircraft)).size;
  const windows: number[] = [];
  for (let day = 1; day <= 7; day++) {
    const start = now - day * 86400,
      end = start + 6 * 3600;
    // Never use a future/overlapping reference window, or infer unobserved minutes as zero.
    if (end > now) continue;
    const rows = records.filter((r) => r.minute * 60 >= start && r.minute * 60 < end);
    if (new Set(rows.map((r) => r.minute)).size >= 324) windows.push(unique(rows));
  }
  const ready = windows.length >= 3;
  return {
    recordedAircraft: unique(records),
    observedMinutes: new Set(records.map((r) => r.minute)).size,
    firstRecordedAt: records.length ? Math.min(...records.map((r) => r.minute)) * 60 : null,
    forecast: ready
      ? {
          count: Math.round(windows.reduce((a, b) => a + b, 0) / windows.length),
          low: Math.min(...windows),
          high: Math.max(...windows),
          referenceWindows: windows.length,
        }
      : null,
  };
}

export type RecordedTrack = {
  id: string;
  icao: string;
  registration: string | null;
  aircraftType: string | null;
  points: NearbySample[];
};
export function recordedTracks(history: NearbyHistory, now: number, hours: number) {
  if (!validNearbyScope(history)) throw new Error('Invalid nearby history scope');
  const samples = history.records
    .filter((r) => r.minute * 60 >= now - Math.min(168, hours) * 3600 && r.minute * 60 <= now)
    .flatMap((r) => r.points ?? [])
    .filter((p) => p[1] >= now - hours * 3600 && p[1] <= now)
    .sort((a, b) => a[1] - b[1]);
  const truncated =
      samples.length > MAX_TRACK_POINTS ||
      (history.trackCutoffTime !== undefined && history.trackCutoffTime >= now - hours * 3600),
    selected = samples.slice(-MAX_TRACK_POINTS),
    tracks: RecordedTrack[] = [],
    active = new Map<string, RecordedTrack>();
  for (const point of selected) {
    let track = active.get(point[0]);
    const previous = track?.points.at(-1);
    if (previous && point[1] <= previous[1]) continue;
    if (!track || !previous || point[1] - previous[1] > 90) {
      track = {
        id: `${point[0]}:${point[1]}`,
        icao: point[0],
        registration: point[5],
        aircraftType: point[6],
        points: [],
      };
      tracks.push(track);
      active.set(point[0], track);
    }
    track.points.push(point);
  }
  return { tracks, truncated, samplingSeconds: 60, altitudeBasis: 'barometric' as const };
}
