export type Observation = {
  icao: string;
  registration: string | null;
  aircraftType: string | null;
  callsign?: string | null;
  time: number;
  receivedAt: number;
  lat: number;
  lon: number;
  baroFt: number | null;
  geomFt: number | null;
  reportedRateFpm: number | null;
  speedKt: number | null;
  trackDeg: number | null;
  source: string;
  positionAge: number;
  altitudeClock: 'unknown' | 'trace';
};
export type Analysis = {
  state: 'collecting' | 'normal' | 'watch' | 'severe' | 'stale';
  rateFpm: number | null;
  accelerationFpmPerSec: number | null;
  reasons: string[];
  contextFlags: string[];
  altitudeBasis: 'barometric';
  points: number;
};
export type Aircraft = {
  observation: Observation;
  analysis: Analysis;
  history: Observation[];
  classification: string;
  route?: import('./routes').RouteResolution;
  forecast?: {
    available: boolean;
    observationTime?: number;
    central?: { seconds: number; lat: number; lon: number } | null;
    scenarios?: { seconds: number; lat: number; lon: number }[];
    reason?: string | null;
  } | null;
};
export const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

// Prototype policy, versioned and deliberately explicit. These are not aircraft limitations.
export const POLICY = {
  version: 'prototype-1',
  windowSeconds: 35,
  maxGapSeconds: 25,
  watchFpm: -3000,
  severeFpm: -6000,
  persistenceSeconds: 3,
  horizontalWindowSeconds: 240,
  horizontalMinimumSeconds: 180,
};

function distanceMetres(a: Observation, b: Observation): number {
  const radians = Math.PI / 180;
  const lat = (b.lat - a.lat) * radians;
  const lon = (b.lon - a.lon) * radians;
  const hav =
    Math.sin(lat / 2) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(lon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, hav)));
}

function horizontalFlags(history: Observation[]): string[] {
  const last = history.at(-1);
  if (!last) return [];
  let start = history.length - 1;
  while (start > 0 && last.time - history[start - 1].time <= POLICY.horizontalWindowSeconds) {
    const gap = history[start].time - history[start - 1].time;
    if (gap <= 0 || gap > POLICY.maxGapSeconds) break;
    start--;
  }
  const points = history.slice(start);
  if (points.length < 6 || last.time - points[0].time < POLICY.horizontalMinimumSeconds) return [];
  const duration = last.time - points[0].time;
  const displacement = distanceMetres(points[0], last);
  let travelled = 0,
    maxRadius = 0;
  for (let i = 1; i < points.length; i++) {
    travelled += distanceMetres(points[i - 1], points[i]);
    maxRadius = Math.max(maxRadius, distanceMetres(points[0], points[i]));
  }
  if (maxRadius < 200)
    return [
      `Low position movement: within 200 m for ${Math.floor(duration / 60)} minutes; verify airborne state and position freshness`,
    ];
  if (travelled > 5000 && displacement < 3000 && displacement / travelled < 0.25)
    return [
      'Loitering / low net progress: travelled over 5 km while remaining within 3 km of the initial position',
    ];
  return [];
}

export function displayState(analysis: Analysis): Analysis['state'] | 'context' {
  return analysis.contextFlags.length &&
    (analysis.state === 'normal' || analysis.state === 'collecting')
    ? 'context'
    : analysis.state;
}

export function normalizeLive(payload: unknown, receivedAt = Date.now() / 1000): Observation[] {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid provider response');
  const p = payload as Record<string, unknown>;
  if (!finite(p.now) || !Array.isArray(p.ac)) throw new Error('Provider response lacks now/ac');
  // ADSBexchange-compatible APIs use milliseconds for now; readsb traces use seconds.
  const snapshotAt = p.now > 1e12 ? p.now / 1000 : p.now;
  if (Math.abs(snapshotAt - receivedAt) > 120)
    throw new Error('Provider snapshot is stale or clock is invalid');
  return p.ac.flatMap((raw: Record<string, unknown>) => {
    if (typeof raw.hex !== 'string' || !/^[a-f0-9]{6}$/i.test(raw.hex)) return [];
    if (!finite(raw.lat) || !finite(raw.lon) || Math.abs(raw.lat) > 90 || Math.abs(raw.lon) > 180)
      return [];
    if (!finite(raw.seen_pos) || raw.seen_pos < 0 || raw.seen_pos > 30 || raw.alt_baro === 'ground')
      return [];
    if (snapshotAt - raw.seen_pos > receivedAt + 5) return [];
    return [
      {
        icao: raw.hex.toLowerCase(),
        registration: typeof raw.r === 'string' ? raw.r : null,
        aircraftType: typeof raw.t === 'string' ? raw.t : null,
        callsign:
          typeof raw.flight === 'string' && /^[A-Z0-9]{2,8}$/.test(raw.flight.trim().toUpperCase())
            ? raw.flight.trim().toUpperCase()
            : null,
        time: snapshotAt - raw.seen_pos,
        receivedAt,
        lat: raw.lat,
        lon: raw.lon,
        baroFt: finite(raw.alt_baro) ? raw.alt_baro : null,
        geomFt: finite(raw.alt_geom) ? raw.alt_geom : null,
        reportedRateFpm: finite(raw.baro_rate) ? raw.baro_rate : null,
        speedKt: finite(raw.gs) ? raw.gs : null,
        trackDeg: finite(raw.track) ? raw.track : null,
        source: `adsb.lol:${typeof raw.type === 'string' ? raw.type : 'unknown'}`,
        positionAge: raw.seen_pos,
        altitudeClock: 'unknown' as const,
      },
    ];
  });
}

export const JET_TYPES = [
  'LJ60',
  'LJ35',
  'LJ45',
  'LJ75',
  'C25A',
  'C25B',
  'C25C',
  'C510',
  'C525',
  'C550',
  'C560',
  'C56X',
  'C680',
  'C68A',
  'C700',
  'C750',
  'GLF4',
  'GLF5',
  'GLF6',
  'GLEX',
  'GL5T',
  'CL60',
  'E50P',
  'E55P',
  'PC24',
];
export const GA_TYPES = [
  'C150',
  'C152',
  'C172',
  'C177',
  'C182',
  'C206',
  'C208',
  'C210',
  'C310',
  'C340',
  'C402',
  'C414',
  'C421',
  'PA28',
  'PA32',
  'PA34',
  'PA44',
  'PA46',
  'SR20',
  'SR22',
  'DA40',
  'DA42',
  'DA62',
  'BE20',
  'BE30',
  'BE36',
  'BE58',
  'PC12',
  'TBM7',
  'TBM8',
  'TBM9',
];

export function classify(type: string | null): string {
  if (type && JET_TYPES.includes(type)) return 'Business jet candidate';
  if (type && GA_TYPES.includes(type)) return 'General aviation candidate';
  return 'Unclassified / outside starter scope';
}

function slope(points: Observation[]): number | null {
  const p = points.filter((x) => finite(x.baroFt));
  if (p.length < 3 || p.at(-1)!.time - p[0].time < 2) return null;
  const start = p[0].time;
  const meanT = p.reduce((s, x) => s + x.time - start, 0) / p.length;
  const meanH = p.reduce((s, x) => s + x.baroFt!, 0) / p.length;
  const denominator = p.reduce((s, x) => s + (x.time - start - meanT) ** 2, 0);
  return denominator
    ? (p.reduce((s, x) => s + (x.time - start - meanT) * (x.baroFt! - meanH), 0) / denominator) * 60
    : null;
}

export function analyze(history: Observation[], clock?: number): Analysis {
  const last = history.at(-1);
  const base: Analysis = {
    state: 'collecting',
    rateFpm: null,
    accelerationFpmPerSec: null,
    reasons: [],
    contextFlags: [],
    altitudeBasis: 'barometric',
    points: 0,
  };
  if (!last) return { ...base, reasons: ['Waiting for telemetry'] };
  if (last.positionAge > 30 || (clock ?? last.receivedAt) - last.time > 30)
    return {
      ...base,
      state: 'stale',
      reasons: ['Position is over 30 seconds old; detection suspended'],
    };
  base.contextFlags = horizontalFlags(history);
  const recent = history.filter(
    (x) => x.time >= last.time - POLICY.windowSeconds && x.time <= last.time,
  );
  // Refuse to bridge reception gaps and invalid/duplicate time steps.
  let begin = 0;
  for (let i = 1; i < recent.length; i++)
    if (
      recent[i].time - recent[i - 1].time > POLICY.maxGapSeconds ||
      recent[i].time <= recent[i - 1].time
    )
      begin = i;
  const points = recent.slice(begin),
    rate = slope(points);
  base.points = points.length;
  base.rateFpm = rate;
  if (rate === null)
    return { ...base, reasons: ['Need at least 3 distinct measurements spanning 2 seconds'] };
  const previous = points.slice(0, -1);
  const prevRate = slope(previous);
  const acceleration =
    prevRate !== null ? (rate - prevRate) / (last.time - previous.at(-1)!.time) : null;
  base.accelerationFpmPerSec = acceleration;
  const reported = last.reportedRateFpm;
  const severe = rate <= POLICY.severeFpm && (reported === null || reported <= POLICY.severeFpm);
  let severeSince = last.time;
  for (let n = points.length - 1; n >= 3; n--) {
    const earlier = slope(points.slice(0, n));
    if (earlier === null || earlier > POLICY.severeFpm) break;
    severeSince = points[n - 1].time;
  }
  const sustained = last.time - severeSince >= POLICY.persistenceSeconds;
  const reasons: string[] = [];
  if (rate <= POLICY.watchFpm)
    reasons.push(`Measured descent ${Math.round(Math.abs(rate)).toLocaleString()} ft/min`);
  if (severe && sustained)
    reasons.push(
      reported === null
        ? 'Severe measured descent sustained across observations'
        : 'Severe descent corroborated by transmitted vertical rate',
    );
  if (reported !== null && Math.abs(reported) >= 32640)
    reasons.push('Transmitted vertical rate may be saturated');
  const tail = points.slice(-4);
  if (
    tail.length === 4 &&
    tail.every((x) => x.baroFt === tail[0].baroFt) &&
    reported !== null &&
    reported < -3000
  )
    reasons.push('Pressure altitude may be frozen; transmitted descent continues');
  if (last.altitudeClock === 'unknown')
    reasons.push('Provider exposes position age, not independent altitude age');
  return {
    ...base,
    state: severe && sustained ? 'severe' : rate <= POLICY.watchFpm ? 'watch' : 'normal',
    reasons: reasons.length ? reasons : ['No descent threshold exceeded'],
  };
}

export type Trace = {
  icao: string;
  r: string;
  t: string;
  timestamp: number;
  trace: (number | string | null | object)[][];
};
export function traceObservations(trace: Trace): Observation[] {
  return trace.trace.flatMap((row) => {
    if (!finite(row[0]) || !finite(row[1]) || !finite(row[2])) return [];
    const time = trace.timestamp + row[0];
    const flags = finite(row[6]) ? row[6] : 0;
    return [
      {
        icao: trace.icao,
        registration: trace.r,
        aircraftType: trace.t,
        time,
        receivedAt: time,
        lat: row[1],
        lon: row[2],
        baroFt: !(flags & 8) && finite(row[3]) ? row[3] : null,
        geomFt: finite(row[10]) ? row[10] : flags & 8 && finite(row[3]) ? row[3] : null,
        speedKt: finite(row[4]) ? row[4] : null,
        trackDeg: finite(row[5]) ? row[5] : null,
        reportedRateFpm: !(flags & 4) && finite(row[7]) ? row[7] : null,
        source: `adsb.lol:${typeof row[9] === 'string' ? row[9] : 'trace'}`,
        positionAge: flags & 1 ? 31 : 0,
        altitudeClock: 'trace' as const,
      },
    ];
  });
}

export function append(history: Observation[], point: Observation): Observation[] {
  if (history.length && point.time <= history.at(-1)!.time) return history;
  return [...history, point].filter((x) => x.time >= point.time - 600);
}
