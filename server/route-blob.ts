import { get, put, BlobPreconditionFailedError, BlobError } from '@vercel/blob';
import { unstable_cache, revalidateTag } from 'next/cache';
import {
  validRouteState,
  routeDue,
  routeAllowance,
  routeSummary,
  refreshHostedRoutes,
  type HostedRouteState,
  type RouteStateStore,
  type VersionedRoutes,
} from './hosted-routes';
import type { Observation } from '../lib/telemetry';

const PATH = 'aviationstack/route-state-v1.json';
const TAG = 'aviationstack-route-state-v1';
export const blobRouteStore: RouteStateStore = {
  async read() {
    const result = await get(PATH, {
      access: 'private',
      useCache: false,
      abortSignal: AbortSignal.timeout(5000),
    });
    if (!result) return null;
    if (result.statusCode !== 200) throw new Error('Route state unavailable');
    const state: unknown = await new Response(result.stream).json();
    if (!validRouteState(state)) throw new Error('Invalid route state; provider calls suspended');
    return { state, etag: result.blob.etag };
  },
  async write(state, etag) {
    try {
      const result = await put(PATH, JSON.stringify(state), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: etag !== null,
        ...(etag ? { ifMatch: etag } : {}),
        contentType: 'application/json',
        cacheControlMaxAge: 60,
        abortSignal: AbortSignal.timeout(5000),
      });
      return { state, etag: result.etag };
    } catch (error) {
      if (
        error instanceof BlobPreconditionFailedError ||
        (error instanceof BlobError && /already exists/i.test(error.message))
      )
        return null;
      throw new Error('Route storage unavailable; provider calls suspended');
    }
  },
};
// The cache reduces storage reads. It never authorizes spending a provider request.
const cachedState = unstable_cache(() => blobRouteStore.read(), ['aviationstack-route-state-v1'], {
  revalidate: 300,
  tags: [TAG],
});
export async function hostedRoutes(
  points: Observation[],
  now: number,
): Promise<{
  state: HostedRouteState | null;
  info: Record<string, unknown>;
}> {
  const key = process.env.AVIATION_STACK_API_KEY;
  if (
    !key ||
    process.env.ROUTE_PROVIDERS_ENABLED === '0' ||
    process.env.VERCEL_ENV !== 'production'
  )
    return { state: null, info: { provider: 'aviationstack', status: 'disabled' } };
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN)
    return {
      state: null,
      info: { provider: 'aviationstack', status: 'storage-required', keyConfigured: true },
    };
  try {
    const allowance = routeAllowance(process.env.AVIATION_STACK_REQUEST_ALLOWANCE);
    let current: VersionedRoutes | null = await cachedState();
    if (
      points.some((p) => p.callsign && now - p.time <= 30) &&
      routeDue(current?.state ?? null, now, allowance)
    ) {
      current = await refreshHostedRoutes(blobRouteStore, points, key, now, allowance, (url) =>
        fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) }),
      );
      revalidateTag(TAG, { expire: 0 });
    }
    return {
      state: current?.state ?? null,
      info: routeSummary(current?.state ?? null, now, allowance),
    };
  } catch {
    return {
      state: null,
      info: { provider: 'aviationstack', status: 'unavailable', keyConfigured: true },
    };
  }
}
