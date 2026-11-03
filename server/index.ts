import http from 'node:http';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import {
  analyze,
  append,
  classify,
  normalizeLive,
  traceObservations,
  type Observation,
  type Trace,
  POLICY,
  displayState,
} from '../lib/telemetry';
import { estimate } from './terrain';
import { publicRequest } from './http';
import { LIVE_SOURCE, inCoverage } from '../lib/coverage';
import { RouteEnrichment, routeSettings } from './routes';

if (fs.existsSync('.env')) process.loadEnvFile('.env');
fs.mkdirSync('data/runtime', { recursive: true });
const db = new Database('data/runtime/telemetry.sqlite');
db.pragma('journal_mode = WAL');
const routes = new RouteEnrichment(db, routeSettings(process.env));
db.exec(`CREATE TABLE IF NOT EXISTS observations(icao TEXT,time REAL,received REAL,json TEXT,PRIMARY KEY(icao,time));
  CREATE TABLE IF NOT EXISTS terrain(key TEXT PRIMARY KEY,elevation REAL);
  CREATE TABLE IF NOT EXISTS terrain_budget(day TEXT PRIMARY KEY,count INTEGER);
  CREATE TABLE IF NOT EXISTS detections(icao TEXT,time REAL,state TEXT,policy TEXT,evidence TEXT,PRIMARY KEY(icao,time));`);
const histories = new Map<string, Observation[]>();
const states = new Map<string, string>();
const forecasts = new Map<
  string,
  { updatedAt: number; result: Awaited<ReturnType<typeof estimate>> }
>();
let forecastBusy = false;
let routeRefresh: Promise<void> = Promise.resolve();
let routeRefreshing = false;
for (const row of db
  .prepare('SELECT json FROM observations WHERE time>? ORDER BY time')
  .all(Date.now() / 1000 - 600) as { json: string }[]) {
  const p = JSON.parse(row.json);
  histories.set(p.icao, append(histories.get(p.icao) ?? [], p));
}
const insert = db.prepare('INSERT OR IGNORE INTO observations VALUES(?,?,?,?)');
const insertDetection = db.prepare('INSERT OR IGNORE INTO detections VALUES(?,?,?,?,?)');
const persist = db.transaction((points: Observation[]) => {
  for (const p of points) {
    const before = histories.get(p.icao) ?? [];
    const after = append(before, p);
    if (after === before) continue;
    insert.run(p.icao, p.time, p.receivedAt, JSON.stringify(p));
    histories.set(p.icao, after);
    const analysis = analyze(after);
    const state = displayState(analysis);
    if (states.get(p.icao) !== state) {
      insertDetection.run(p.icao, p.time, state, POLICY.version, JSON.stringify(analysis));
      states.set(p.icao, state);
    }
  }
});
async function forecastSevere() {
  if (forecastBusy || stopping) return;
  const history = [...histories.values()].find((h) => {
    const p = h.at(-1)!;
    return (
      !classify(p.aircraftType).startsWith('Unclassified') &&
      analyze(h, Date.now() / 1000).state === 'severe' &&
      Date.now() / 1000 - (forecasts.get(p.icao)?.updatedAt ?? 0) > 30
    );
  });
  if (!history) return;
  forecastBusy = true;
  const p = history.at(-1)!;
  try {
    const result = await estimate(db, p, analyze(history));
    forecasts.set(p.icao, { updatedAt: Date.now() / 1000, result });
  } catch (error) {
    console.error(
      'Automatic terrain forecast unavailable:',
      error instanceof Error ? error.message : 'unknown error',
    );
  } finally {
    forecastBusy = false;
  }
}
const replay = traceObservations(
  JSON.parse(fs.readFileSync('public/data/learjet-2026-11-01.json', 'utf8')) as Trace,
);
const numeric = (name: string, fallback: number, min: number, max: number) => {
  const n = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Invalid ${name}`);
  return n;
};
const interval = numeric('AIRCRAFT_POLL_SECONDS', 10, 5, 300);
let lastSuccess: number | null = null,
  lastError: string | null = null,
  failures = 0,
  stopping = false,
  polls = 0;
let timer: ReturnType<typeof setTimeout>;
async function poll() {
  if (stopping) return;
  let wait = interval;
  try {
    const response = await publicRequest(LIVE_SOURCE);
    if (!response.ok) {
      wait = Math.max(interval, Number(response.headers.get('Retry-After')) || 60);
      throw new Error(`Telemetry provider HTTP ${response.status}`);
    }
    const points = normalizeLive(await response.json()).filter(inCoverage);
    persist(points);
    if (!routeRefreshing) {
      routeRefreshing = true;
      routeRefresh = routes
        .refresh(points)
        .catch(() => console.error('Route enrichment unavailable'))
        .finally(() => {
          routeRefreshing = false;
        });
    }
    lastSuccess = Date.now() / 1000;
    lastError = null;
    failures = 0;
    polls++;
    void forecastSevere();
    for (const [icao, h] of histories)
      if (h.at(-1)!.time < Date.now() / 1000 - 600) histories.delete(icao);
    // Retain the local evaluation record for seven days, not indefinitely.
    db.prepare('DELETE FROM observations WHERE time<?').run(Date.now() / 1000 - 7 * 86400);
    db.prepare('DELETE FROM detections WHERE time<?').run(Date.now() / 1000 - 7 * 86400);
  } catch (error) {
    lastError = error instanceof Error ? error.message : 'Telemetry request failed';
    failures++;
    wait = Math.max(wait, Math.min(300, interval * 2 ** failures));
    console.error(lastError);
  }
  timer = setTimeout(poll, (wait + Math.random()) * 1000);
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const send = (status: number, body: unknown) => {
    res.writeHead(status);
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') return send(405, { error: 'Only GET is supported' });
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (url.pathname === '/api/live') {
      const clock = Date.now() / 1000;
      const aircraft = [...histories.values()]
        .filter((h) => clock - h.at(-1)!.time < 600)
        .map((history) => ({
          observation: history.at(-1),
          history,
          analysis: analyze(history, clock),
          classification: classify(history.at(-1)!.aircraftType),
          route: routes.resolve(history.at(-1)!, clock),
          forecast: forecasts.get(history.at(-1)!.icao)?.result ?? null,
        }));
      return send(200, {
        aircraft,
        lastSuccess,
        lastError,
        polls,
        interval,
        region: { name: 'Australia, New Zealand and Southeast Asia' },
        clock,
        provider: 'ADSB.lol',
        routeProviders: routes.usage(clock),
      });
    }
    if (url.pathname === '/api/health')
      return send(200, {
        status: lastSuccess && Date.now() / 1000 - lastSuccess < 60 ? 'ok' : 'degraded',
        lastSuccess,
        lastError,
        polls,
        routeProviders: routes.usage(Date.now() / 1000),
      });
    if (url.pathname === '/api/projection') {
      let p: Observation | undefined,
        history: Observation[] = [];
      if (url.searchParams.get('mode') === 'replay') {
        const index = Number(url.searchParams.get('index'));
        if (!Number.isInteger(index) || index < 0 || index >= replay.length)
          return send(400, { error: 'Invalid replay index' });
        p = replay[index];
        history = replay.slice(0, index + 1);
      } else {
        const icao = url.searchParams.get('icao') ?? '';
        if (!/^[a-f0-9]{6}$/.test(icao)) return send(400, { error: 'Invalid aircraft identifier' });
        history = histories.get(icao) ?? [];
        p = history.at(-1);
      }
      if (!p) return send(404, { error: 'Aircraft not found' });
      const analysis = analyze(
        history,
        url.searchParams.get('mode') === 'replay' ? p.time : Date.now() / 1000,
      );
      if (analysis.state === 'stale')
        return send(200, { available: false, reason: 'Telemetry stale; forecast suspended' });
      return send(200, await estimate(db, p, analysis));
    }
    return send(404, { error: 'Endpoint not found' });
  } catch (error) {
    return send(503, {
      available: false,
      reason: error instanceof Error ? error.message : 'Data unavailable',
    });
  }
});
server.listen(numeric('AIRCRAFT_API_PORT', 5070, 1024, 65535), '127.0.0.1', () => {
  console.log('Aircraft telemetry API: http://127.0.0.1:5070');
  void poll();
});
function stop() {
  stopping = true;
  clearTimeout(timer);
  server.close(async () => {
    await routeRefresh;
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
