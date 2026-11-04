import { validCoordinates, recordedTracks, NEARBY_RADIUS_KM } from '../../../lib/nearby';
import { loadNearbyHistory, storageReady } from '../../../server/nearby-store';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 500) return Response.json({ error: 'Invalid location' }, { status: 400 });
    const { lat, lon, hours } = JSON.parse(raw);
    if (!validCoordinates(lat, lon) || ![24, 168].includes(hours))
      return Response.json({ error: 'Invalid history range' }, { status: 400 });
    if (!storageReady())
      return Response.json({ error: 'History is temporarily unavailable' }, { status: 503 });
    const clock = Date.now() / 1000,
      history = await loadNearbyHistory(lat, lon);
    return Response.json(
      { ...recordedTracks(history, clock, hours), clock, hours, radiusKm: NEARBY_RADIUS_KM },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ error: 'History is temporarily unavailable' }, { status: 503 });
  }
}
