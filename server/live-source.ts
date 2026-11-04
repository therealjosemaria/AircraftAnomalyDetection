import { normalizeLive, type Observation } from '../lib/telemetry';
import { LIVE_SOURCE, inCoverage } from '../lib/coverage';
export class LiveSourceError extends Error {
  constructor(
    public reason: string,
    public retryAfter = '30',
  ) {
    super(reason);
  }
}
type Fetcher = (
  url: string,
  options: RequestInit & { next?: { revalidate: number } },
) => Promise<Response>;
export async function fetchLiveObservations(
  request: Fetcher = fetch,
  clock: () => number = () => Date.now() / 1000,
): Promise<Observation[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await request(LIVE_SOURCE, {
        ...(attempt ? { cache: 'no-store' as const } : { next: { revalidate: 10 } }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        if (
          response.headers.has('Retry-After') ||
          response.status === 429 ||
          response.status < 500 ||
          attempt
        )
          throw new LiveSourceError(
            `upstream-http-${response.status}`,
            response.headers.get('Retry-After') ?? '30',
          );
        continue;
      }
      return normalizeLive(await response.json(), clock()).filter(inCoverage);
    } catch (error) {
      if (error instanceof LiveSourceError) throw error;
      if (attempt) throw new LiveSourceError('upstream-transport-or-invalid-snapshot');
    }
  }
  throw new LiveSourceError('upstream-unavailable');
}
