import {
  validCoordinates,
  recordedTracks,
  NEARBY_RADIUS_KM,
  validNearbyRadius,
  summarizeNearby,
} from '../../../lib/nearby';
import { loadNearbyHistory, storageReady } from '../../../server/nearby-store';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 500) return Response.json({ error: 'Invalid location' }, { status: 400 });
    const { lat, lon, hours, radiusKm = NEARBY_RADIUS_KM } = JSON.parse(raw);
    if (
      !validCoordinates(lat, lon) ||
      !validNearbyRadius(radiusKm) ||
      ![0, 24, 168].includes(hours)
    )
      return Response.json({ error: 'Invalid history range' }, { status: 400 });
    if (!storageReady())
      return Response.json({ error: 'History is temporarily unavailable' }, { status: 503 });
    const clock = Date.now() / 1000,
      history = await loadNearbyHistory(lat, lon, radiusKm);
    return Response.json(
      {
        ...(hours === 0 ? { tracks: [], truncated: false } : recordedTracks(history, clock, hours)),
        stats: summarizeNearby(history, clock),
        clock,
        hours,
        radiusKm,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ error: 'History is temporarily unavailable' }, { status: 503 });
  }
}
