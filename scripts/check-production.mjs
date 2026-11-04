const base = new URL(
  process.env.AIRCRAFT_CHECK_URL || 'https://aircraft-anomaly-detection.vercel.app',
);
if (!['http:', 'https:'].includes(base.protocol)) throw new Error('Invalid check URL');
const samples = [];
for (let i = 0; i < 3; i++) {
  const response = await fetch(new URL('/api/live', base), { signal: AbortSignal.timeout(45000) });
  const payload = await response.json();
  if (!response.ok || !Array.isArray(payload.aircraft))
    throw new Error(`Live endpoint failed: ${response.status}`);
  const now = Date.now() / 1000;
  const ages = payload.aircraft.map((a) => now - a.observation.time);
  const sample = {
    status: response.status,
    cache: response.headers.get('x-vercel-cache'),
    age: response.headers.get('age'),
    browserCache: response.headers.get('cache-control'),
    clock: payload.clock,
    aircraft: ages.length,
    freshPositions: ages.filter((age) => age >= -5 && age <= 30).length,
    providers: payload.routeProvider?.providers?.map((p) => ({
      provider: p.provider,
      used: p.used,
      allowance: p.allowance,
      status: p.status,
    })),
  };
  if (!Number.isFinite(payload.clock) || now - payload.clock > 60 || payload.clock > now + 5)
    throw new Error('Live response clock is invalid or delayed');
  samples.push(sample);
}
console.log(
  JSON.stringify(
    {
      origin: base.origin,
      samples,
      sharedClock: new Set(samples.map((s) => s.clock)).size < samples.length,
    },
    null,
    2,
  ),
);
