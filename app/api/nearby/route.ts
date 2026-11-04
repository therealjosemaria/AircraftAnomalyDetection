import { fetchLiveObservations, LiveSourceError } from '../../../server/live-source';
import {
  validCoordinates,
  nearbyAircraft,
  summarizeNearby,
  type Place,
  NEARBY_RADIUS_KM,
  NEARBY_QUERY_NM,
} from '../../../lib/nearby';
import { captureNearby, storageReady } from '../../../server/nearby-store';
export const runtime = 'nodejs';
export const maxDuration = 45;
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 500) return Response.json({ error: 'Invalid location' }, { status: 400 });
    const { lat, lon } = JSON.parse(raw);
    if (!validCoordinates(lat, lon))
      return Response.json({ error: 'Invalid coordinates' }, { status: 400 });
    // All delivered aircraft types, with the shared bounded stale/transport recovery.
    const points = await fetchLiveObservations(fetch, () => Date.now() / 1000, {
      source: `https://api.adsb.lol/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${NEARBY_QUERY_NM}`,
      filter: () => true,
      maxSnapshotAge: 30,
    });
    const place: Place = { lat, lon, name: '' },
      clock = Date.now() / 1000,
      current = nearbyAircraft(points, place, clock);
    let history = null,
      historyAvailable = false;
    if (storageReady())
      try {
        history = await captureNearby(lat, lon, current, clock);
        historyAvailable = true;
      } catch {}
    return Response.json(
      {
        clock,
        radiusKm: NEARBY_RADIUS_KM,
        aircraft: current,
        context: current,
        liveAvailable: true,
        historyAvailable,
        stats: history ? summarizeNearby(history, clock) : null,
        collectionMode: 'while-viewed',
        source: 'ADSB.lol',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return Response.json(
      { error: 'Live updates delayed. Retrying shortly.' },
      {
        status: 503,
        headers: { 'Retry-After': error instanceof LiveSourceError ? error.retryAfter : '30' },
      },
    );
  }
}
