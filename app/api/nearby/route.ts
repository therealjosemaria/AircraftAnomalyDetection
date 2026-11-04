import { normalizeLive } from '../../../lib/telemetry';
import { validCoordinates, nearbyAircraft, summarizeNearby, type Place } from '../../../lib/nearby';
import { captureNearby, storageReady } from '../../../server/nearby-store';
export const runtime = 'nodejs';
export const maxDuration = 30;
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 500) return Response.json({ error: 'Invalid location' }, { status: 400 });
    const { lat, lon } = JSON.parse(raw);
    if (!validCoordinates(lat, lon))
      return Response.json({ error: 'Invalid coordinates' }, { status: 400 });
    const place: Place = { lat, lon, name: '' },
      clock = Date.now() / 1000;
    // A geographic query includes every aircraft type delivered by the provider in this area.
    const r = await fetch(`https://api.adsb.lol/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/10`, {
      next: { revalidate: 10 },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok)
      return Response.json(
        { error: 'Live updates delayed. Retrying shortly.' },
        { status: 503, headers: { 'Retry-After': r.headers.get('Retry-After') ?? '30' } },
      );
    const payload = await r.json(),
      points = normalizeLive(payload, clock),
      current = nearbyAircraft(points, place, clock);
    const snapshot = payload.now > 1e12 ? payload.now / 1000 : payload.now;
    const fresh = Number.isFinite(snapshot) && clock - snapshot <= 30 && snapshot <= clock + 5;
    let history = null,
      historyAvailable = false;
    if (fresh && storageReady())
      try {
        history = await captureNearby(lat, lon, current, clock);
        historyAvailable = true;
      } catch {}
    return Response.json(
      {
        clock,
        radiusKm: 1,
        aircraft: current,
        context: points,
        liveAvailable: fresh,
        historyAvailable,
        stats: history ? summarizeNearby(history, clock) : null,
        collectionMode: 'while-viewed',
        source: 'ADSB.lol',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ error: 'Live updates delayed. Retrying shortly.' }, { status: 503 });
  }
}
