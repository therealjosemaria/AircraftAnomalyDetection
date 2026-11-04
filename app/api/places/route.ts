import { createHash } from 'node:crypto';
import { readPrivate, writePrivate, storageReady } from '../../../server/nearby-store';
import { validCoordinates, type Place } from '../../../lib/nearby';
export const runtime = 'nodejs';
export const maxDuration = 45;
function json(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set('Cache-Control', 'no-store');
  return Response.json(body, { ...init, headers });
}
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 1000) return json({ error: 'Address is too long' }, { status: 400 });
    const input = JSON.parse(raw),
      q = typeof input.query === 'string' ? input.query.trim() : '';
    const coordinate = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    const lat = coordinate ? Number(coordinate[1]) : input.lat,
      lon = coordinate ? Number(coordinate[2]) : input.lon;
    const reverse = validCoordinates(lat, lon);
    if (!reverse && (q.length < 3 || q.length > 200))
      return json({ error: 'Enter an address or coordinates' }, { status: 400 });
    const fallback = reverse ? [{ lat, lon, name: `${lat.toFixed(5)}, ${lon.toFixed(5)}` }] : [];
    if (!storageReady())
      return reverse
        ? json({ places: fallback })
        : json(
            { error: 'Address search is temporarily unavailable. Select a map point instead.' },
            { status: 503 },
          );
    const lookup = reverse
      ? `reverse:${lat.toFixed(5)},${lon.toFixed(5)}`
      : `search:${q.toLowerCase()}`;
    const path = `geocoding/gumwheel-${createHash('sha256').update(lookup).digest('hex')}.json`;
    const cached = await readPrivate<{ at: number; places: Place[] }>(path);
    if (cached && Date.now() - cached.data.at < 30 * 86400000)
      return json({
        places: reverse ? cached.data.places.map((p) => ({ ...p, lat, lon })) : cached.data.places,
      });
    const now = Date.now(),
      throttlePath = 'geocoding/throttle-v1.json',
      gate = await readPrivate<{ at: number }>(throttlePath);
    if (gate && now - gate.data.at < 2000)
      return reverse
        ? json({ places: fallback })
        : json(
            { error: 'Please wait a moment and try again.' },
            { status: 429, headers: { 'Retry-After': '2' } },
          );
    if (!(await writePrivate(throttlePath, { at: now }, gate?.etag ?? null)))
      return reverse
        ? json({ places: fallback })
        : json({ error: 'Please try again in a moment.' }, { status: 429 });
    const base = process.env.GUMWHEEL_PLACES_URL || 'https://www.gumwheel.com';
    const r = await fetch(
      `${base.replace(/\/$/, '')}/api/${reverse ? 'place-label' : 'place-search'}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(
          reverse
            ? { pin: { latitude: lat, longitude: lon } }
            : { text: q, bias: { latitude: -33.87, longitude: 151.21 }, countryCode: 'au' },
        ),
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      },
    );
    if (!r.ok) throw new Error('Location service unavailable');
    const data = await r.json();
    const places: Place[] = reverse
      ? [
          {
            lat,
            lon,
            name:
              typeof data.label === 'string' && data.label.trim() ? data.label : fallback[0].name,
            countryCode: typeof data.countryCode === 'string' ? data.countryCode : undefined,
          },
        ]
      : (Array.isArray(data.places) ? data.places : []).flatMap(
          (p: { latitude?: number; longitude?: number; label?: string; countryCode?: string }) =>
            validCoordinates(p.latitude, p.longitude)
              ? [
                  {
                    lat: p.latitude!,
                    lon: p.longitude!,
                    name: typeof p.label === 'string' ? p.label : `${p.latitude}, ${p.longitude}`,
                    countryCode: typeof p.countryCode === 'string' ? p.countryCode : undefined,
                  },
                ]
              : [],
        );
    await writePrivate(path, { at: now, places }, cached?.etag ?? null);
    return json({ places });
  } catch {
    return json(
      { error: 'Address search is unavailable. Select a map point or try again.' },
      { status: 503 },
    );
  }
}
