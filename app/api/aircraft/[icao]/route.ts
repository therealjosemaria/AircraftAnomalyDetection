import { fetchLiveObservations, LiveSourceError } from '../../../../server/live-source';
import { cachedRouteRecords } from '../../../../server/route-blob';
import { resolveRoute } from '../../../../lib/routes';
import { analyze, classify } from '../../../../lib/telemetry';
export const runtime = 'nodejs';
export const maxDuration = 30;
export async function GET(_request: Request, { params }: { params: Promise<{ icao: string }> }) {
  const { icao } = await params;
  if (!/^[a-f0-9]{6}$/i.test(icao))
    return Response.json({ error: 'Invalid aircraft identifier' }, { status: 400 });
  const id = icao.toLowerCase();
  try {
    const [points, records] = await Promise.all([
      fetchLiveObservations(fetch, () => Date.now() / 1000, {
        source: `https://api.adsb.lol/v2/icao/${id}`,
        filter: (p) => p.icao === id,
        maxSnapshotAge: 30,
      }),
      cachedRouteRecords(),
    ]);
    const clock = Date.now() / 1000,
      observation = points[0];
    return Response.json(
      {
        aircraft: observation
          ? {
              observation,
              history: [observation],
              analysis: analyze([observation], clock),
              classification: classify(observation.aircraftType),
              route: resolveRoute(observation, records, clock),
            }
          : null,
        clock,
      },
      { headers: { 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 's-maxage=5' } },
    );
  } catch (error) {
    return Response.json(
      { error: 'Aircraft updates delayed. Retrying shortly.' },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': error instanceof LiveSourceError ? error.retryAfter : '30',
        },
      },
    );
  }
}
