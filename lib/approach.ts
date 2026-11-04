import { distanceKm, type Place } from './nearby';
import type { Observation } from './telemetry';
export const PASS_HORIZON_MINUTES = 10;
export const PASS_POLICY_VERSION = 'current-track-10m-v1';
const R = 6371,
  RAD = Math.PI / 180;
export type ClosestPass = {
  distanceKm: number;
  minutes: number;
  horizonMinutes: number;
  policyVersion: typeof PASS_POLICY_VERSION;
};
// Horizontal, constant-groundspeed/track projection; never a filed route or measured flight point.
export function closestPass(p: Observation, place: Place, now: number): ClosestPass | null {
  if (
    !Number.isFinite(now) ||
    !Number.isFinite(p.time) ||
    now - p.time > 30 ||
    p.time > now + 5 ||
    p.speedKt == null ||
    !Number.isFinite(p.speedKt) ||
    p.speedKt <= 0 ||
    p.trackDeg == null ||
    !Number.isFinite(p.trackDeg) ||
    p.trackDeg < 0 ||
    p.trackDeg >= 360
  )
    return null;
  const speed = (p.speedKt * 1.852) / 60,
    age = Math.max(0, now - p.time) / 60;
  const maxAngle = (speed * (age + PASS_HORIZON_MINUTES)) / R;
  if (!Number.isFinite(maxAngle) || maxAngle >= Math.PI) return null;
  const lat1 = p.lat * RAD,
    lat2 = place.lat * RAD,
    deltaLon = (place.lon - p.lon) * RAD;
  const bearing = Math.atan2(
    Math.sin(deltaLon) * Math.cos(lat2),
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon),
  );
  const d = distanceKm(p, place) / R,
    track = p.trackDeg * RAD;
  const along = Math.atan2(Math.sin(d) * Math.cos(bearing - track), Math.cos(d));
  const angle = Math.max((speed * age) / R, Math.min(maxAngle, along));
  const lat = Math.asin(
    Math.sin(lat1) * Math.cos(angle) + Math.cos(lat1) * Math.sin(angle) * Math.cos(track),
  );
  const lon =
    p.lon * RAD +
    Math.atan2(
      Math.sin(track) * Math.sin(angle) * Math.cos(lat1),
      Math.cos(angle) - Math.sin(lat1) * Math.sin(lat),
    );
  const point = { lat: lat / RAD, lon: ((lon / RAD + 540) % 360) - 180 };
  const distance = distanceKm(point, place),
    minutes = Math.max(0, (angle * R) / speed - age);
  return Number.isFinite(distance) && Number.isFinite(minutes)
    ? {
        distanceKm: distance,
        minutes,
        horizonMinutes: PASS_HORIZON_MINUTES,
        policyVersion: PASS_POLICY_VERSION,
      }
    : null;
}
export function metricDistance(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return '—';
  return km < 1
    ? `${Math.round(km * 1000)} m`
    : `${km.toLocaleString('en-AU', { maximumFractionDigits: 1 })} km`;
}
export const altitudeMetres = (feet: number | null | undefined) =>
  feet == null ? null : feet * 0.3048;
export const speedKmh = (knots: number | null | undefined) =>
  knots == null ? null : knots * 1.852;
