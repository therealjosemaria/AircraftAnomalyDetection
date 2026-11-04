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
import type { RouteProvider } from '../lib/routes';
import type { Observation } from '../lib/telemetry';

const TAG = 'aviationstack-route-state-v1';
export function blobRouteStore(provider: RouteProvider): RouteStateStore {
  const PATH = `${provider}/route-state-v1.json`;
  return {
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
}
// The cache reduces storage reads. It never authorizes spending a provider request.
const cachedState = unstable_cache(
  (provider: RouteProvider) => blobRouteStore(provider).read(),
  ['aviationstack-route-state-v1'],
  {
    revalidate: 300,
    tags: [TAG],
  },
);
async function hostedProvider(
  provider: RouteProvider,
  points: Observation[],
  now: number,
): Promise<{
  state: HostedRouteState | null;
  info: Record<string, unknown>;
}> {
  const prefix = provider === 'airlabs' ? 'AIR_LABS' : 'AVIATION_STACK';
  const key = process.env[`${prefix}_API_KEY`];
  if (
    !key ||
    process.env.ROUTE_PROVIDERS_ENABLED === '0' ||
    process.env.VERCEL_ENV !== 'production'
  )
    return { state: null, info: { provider, status: 'disabled' } };
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN)
    return {
      state: null,
      info: { provider, status: 'storage-required', keyConfigured: true },
    };
  try {
    const allowance = routeAllowance(process.env[`${prefix}_REQUEST_ALLOWANCE`], provider);
    let current: VersionedRoutes | null = await cachedState(provider);
    if (
      points.some((p) => p.callsign && now - p.time <= 30) &&
      routeDue(current?.state ?? null, now, allowance, provider)
    ) {
      current = await refreshHostedRoutes(
        blobRouteStore(provider),
        points,
        key,
        now,
        allowance,
        (url) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) }),
        provider,
      );
      revalidateTag(TAG, { expire: 0 });
    }
    return {
      state: current?.state ?? null,
      info: routeSummary(current?.state ?? null, now, allowance, provider),
    };
  } catch {
    return {
      state: null,
      info: { provider, status: 'unavailable', keyConfigured: true },
    };
  }
}

export async function hostedRoutes(points: Observation[], now: number) {
  const results = await Promise.all(
    (['aviationstack', 'airlabs'] as RouteProvider[]).map((provider) =>
      hostedProvider(provider, points, now),
    ),
  );
  return {
    state: {
      version: 1 as const,
      attempts: [],
      records: results.flatMap((r) => r.state?.records ?? []),
      lastResult: 'ok' as const,
    },
    info: { ...results[0].info, providers: results.map((r) => r.info) },
  };
}

// Aircraft detail views reuse existing enrichment; they never reserve a provider call.
export async function cachedRouteRecords() {
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) return [];
  const states = await Promise.all(
    (['aviationstack', 'airlabs'] as RouteProvider[]).map(async (provider) => {
      try {
        return (await cachedState(provider))?.state.records ?? [];
      } catch {
        return [];
      }
    }),
  );
  return states.flat();
}
