import { JET_TYPES, GA_TYPES, type Observation } from './telemetry';
export const MONITORED_TYPES = [...JET_TYPES, ...GA_TYPES];
// Geographic envelopes include surrounding waters; these are not national borders.
export function inCoverage(p: Pick<Observation, 'lat' | 'lon'>) {
  return (
    (p.lat >= -45 && p.lat <= -9 && p.lon >= 95 && p.lon <= 155) ||
    (p.lat >= -49 && p.lat <= -33 && (p.lon >= 165 || p.lon <= -175)) ||
    (p.lat >= -12 && p.lat <= 29 && p.lon >= 92 && p.lon <= 142)
  );
}
export const LIVE_SOURCE = `https://api.adsb.lol/v2/type/${MONITORED_TYPES.join(',')}`;
