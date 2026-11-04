import type { RouteResolution } from './routes';
export const SYDNEY_BOUNDS: [[number, number], [number, number]] = [
  [-34.22, 150.52],
  [-33.45, 151.45],
];
export function mapLongitude(lon: number, reference = 134): number {
  return lon + 360 * Math.round((reference - lon) / 360);
}
// Airport-to-airport geographic context only; no waypoints, intent or flight plan is inferred.
export function approximateRoute(route: RouteResolution | undefined): [number, number][] | null {
  if (route?.status !== 'matched') return null;
  const a = route.departure?.location,
    b = route.arrival?.location;
  if (
    !a ||
    !b ||
    ![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite) ||
    Math.abs(a.lat) > 90 ||
    Math.abs(b.lat) > 90 ||
    Math.abs(a.lon) > 180 ||
    Math.abs(b.lon) > 180
  )
    return null;
  const rad = Math.PI / 180;
  const vector = (p: { lat: number; lon: number }) => [
    Math.cos(p.lat * rad) * Math.cos(p.lon * rad),
    Math.cos(p.lat * rad) * Math.sin(p.lon * rad),
    Math.sin(p.lat * rad),
  ];
  const u = vector(a),
    v = vector(b);
  const angle = Math.acos(
    Math.max(
      -1,
      Math.min(
        1,
        u.reduce((sum, n, i) => sum + n * v[i], 0),
      ),
    ),
  );
  if (angle < 1e-6 || Math.PI - angle < 1e-6) return null;
  const points: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const f = i / 64,
      left = Math.sin((1 - f) * angle) / Math.sin(angle),
      right = Math.sin(f * angle) / Math.sin(angle);
    const w = u.map((n, j) => n * left + v[j] * right);
    const lon = mapLongitude(Math.atan2(w[1], w[0]) / rad, points.at(-1)?.[1] ?? 134);
    points.push([Math.atan2(w[2], Math.hypot(w[0], w[1])) / rad, lon]);
  }
  return points;
}
