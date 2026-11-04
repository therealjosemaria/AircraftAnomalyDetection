import { get, put, head, BlobPreconditionFailedError, BlobError } from '@vercel/blob';
import { conditionalWriteEtag } from './blob-etag';
import { createHash } from 'node:crypto';
import {
  recordMinute,
  emptyNearbyHistory,
  validNearbyScope,
  NEARBY_RADIUS_KM,
  type NearbyHistory,
} from '../lib/nearby';
import type { Observation } from '../lib/telemetry';
const options = () => ({ access: 'private' as const, abortSignal: AbortSignal.timeout(5000) });
export function storageReady() {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}
export async function readPrivate<T>(path: string): Promise<{ data: T; etag: string } | null> {
  const r = await get(path, { ...options(), useCache: false });
  if (!r) return null;
  if (r.statusCode !== 200) throw new Error('Storage unavailable');
  return { data: (await new Response(r.stream).json()) as T, etag: r.blob.etag };
}
export async function writePrivate<T>(path: string, data: T, etag: string | null) {
  try {
    const currentEtag = await conditionalWriteEtag(etag, () =>
      head(path, { abortSignal: AbortSignal.timeout(5000) }),
    );
    if (currentEtag === undefined) return false;
    if (etag?.startsWith('W/')) console.info('Private state weak read tag corroborated');
    await put(path, JSON.stringify(data), {
      ...options(),
      allowOverwrite: currentEtag !== null,
      ...(currentEtag ? { ifMatch: currentEtag } : {}),
      addRandomSuffix: false,
      contentType: 'application/json',
    });
    return true;
  } catch (e) {
    const name = e instanceof Error && /^[A-Za-z]{1,64}$/.test(e.name) ? e.name : 'UnknownError';
    console.warn('Private state write failed', {
      errorType: name,
      conflict: e instanceof BlobPreconditionFailedError,
    });
    if (
      e instanceof BlobPreconditionFailedError ||
      (e instanceof BlobError && /already exists/i.test(e.message))
    )
      return false;
    throw new Error('Storage unavailable');
  }
}
export function locationKey(lat: number, lon: number) {
  return createHash('sha256')
    .update(`${lat.toFixed(4)},${lon.toFixed(4)}`)
    .digest('hex')
    .slice(0, 24);
}
export function nearbyHistoryPath(lat: number, lon: number, radiusKm = NEARBY_RADIUS_KM) {
  return `nearby/radius-${radiusKm}km-v2/${locationKey(lat, lon)}/week-v2.json`;
}
export async function captureNearby(
  lat: number,
  lon: number,
  points: Observation[],
  now: number,
  radiusKm = NEARBY_RADIUS_KM,
) {
  const path = nearbyHistoryPath(lat, lon, radiusKm);
  for (let i = 0; i < 3; i++) {
    const previous = await readPrivate<NearbyHistory>(path);
    const history = previous?.data ?? emptyNearbyHistory(radiusKm);
    if (!validNearbyScope(history, radiusKm)) throw new Error('Invalid history');
    // One write per observed minute, shared across visitors; no retry on each aircraft update.
    if (history.records.some((r) => r.minute === Math.floor(now / 60))) return history;
    const next = recordMinute(history, points, now);
    if (await writePrivate(path, next, previous?.etag ?? null)) return next;
  }
  throw new Error('History busy');
}

export async function loadNearbyHistory(lat: number, lon: number, radiusKm = NEARBY_RADIUS_KM) {
  const saved = await readPrivate<NearbyHistory>(nearbyHistoryPath(lat, lon, radiusKm));
  const history = saved?.data ?? emptyNearbyHistory(radiusKm);
  if (!validNearbyScope(history, radiusKm)) throw new Error('Invalid history scope');
  return history;
}
