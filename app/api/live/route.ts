import { analyze, classify } from '../../../lib/telemetry';
import { fetchLiveObservations, LiveSourceError } from '../../../server/live-source';
import { hostedRoutes } from '../../../server/route-blob';
import { attachRoutes } from '../../../server/hosted-routes';

export const runtime = 'nodejs';
export const maxDuration = 45;

export async function GET() {
  const backend =
    process.env.AIRCRAFT_API_URL || (!process.env.VERCEL ? 'http://127.0.0.1:5070' : null);
  try {
    if (backend) {
      const response = await fetch(`${backend.replace(/\/$/, '')}/api/live`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      return new Response(await response.text(), {
        status: response.status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    const observations = await fetchLiveObservations();
    const clock = Date.now() / 1000;
    const routes = await hostedRoutes(observations, clock);
    return Response.json(
      {
        aircraft: attachRoutes(observations, routes.state, clock).map(({ observation, route }) => ({
          observation,
          route,
          history: [observation],
          analysis: analyze([observation], clock),
          classification: classify(observation.aircraftType),
        })),
        clock,
        lastSuccess: clock,
        lastError: null,
        polls: null,
        interval: 10,
        region: { name: 'Australia, New Zealand and Southeast Asia' },
        provider: 'ADSB.lol',
        collectionMode: 'viewer-session',
        routeProvider: routes.info,
      },
      { headers: { 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 's-maxage=5' } },
    );
  } catch (error) {
    console.error(
      'Live telemetry unavailable:',
      error instanceof LiveSourceError ? error.reason : 'backend-unavailable',
    );
    return Response.json(
      { error: 'Live updates are delayed. Retrying shortly.' },
      {
        status: 503,
        headers: {
          'Retry-After': error instanceof LiveSourceError ? error.retryAfter : '30',
          'Cache-Control': 'no-store',
        },
      },
    );
  }
}
