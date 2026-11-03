import type Database from 'better-sqlite3';
import { parseRoutes, resolveRoute, type RouteProvider, type RouteRecord } from '../lib/routes';
import type { Observation } from '../lib/telemetry';
import { publicRequest } from './http';

export type RouteSettings = {
  key: string;
  allowance: number;
  spacingSeconds: number;
};
export type RouteSettingsMap = Partial<Record<RouteProvider, RouteSettings>>;
const WINDOW = 31 * 86400;
const providers: RouteProvider[] = ['airlabs', 'aviationstack'];

export function routeSettings(env: Record<string, string | undefined>): RouteSettingsMap {
  if (env.ROUTE_PROVIDERS_ENABLED !== '1') return {};
  const result: RouteSettingsMap = {};
  for (const provider of providers) {
    const prefix = provider.toUpperCase(),
      key = env[`${prefix}_API_KEY`];
    if (!key) continue;
    const maximum = provider === 'airlabs' ? 900 : 90;
    const allowance = Number(env[`${prefix}_REQUEST_ALLOWANCE`] ?? maximum);
    if (!Number.isInteger(allowance) || allowance < 0 || allowance > maximum)
      throw new Error(`Invalid ${prefix}_REQUEST_ALLOWANCE (0–${maximum})`);
    result[provider] = {
      key,
      allowance,
      spacingSeconds: provider === 'airlabs' ? 3600 : 12 * 3600,
    };
  }
  return result;
}

export class RouteEnrichment {
  private busy = false;
  constructor(
    private db: Database.Database,
    private settings: RouteSettingsMap,
    private request: (url: string) => Promise<Response> = publicRequest,
  ) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS route_attempts(provider TEXT, time REAL);
      CREATE INDEX IF NOT EXISTS route_attempt_clock ON route_attempts(provider,time);
      CREATE TABLE IF NOT EXISTS route_cache(
        provider TEXT, callsign TEXT, checked REAL, records TEXT,
        PRIMARY KEY(provider,callsign));
    `);
  }
  records(callsign: string | null | undefined): RouteRecord[] {
    if (!callsign) return [];
    const rows = this.db
      .prepare('SELECT records FROM route_cache WHERE callsign=?')
      .all(callsign) as { records: string }[];
    return rows.flatMap((r) => JSON.parse(r.records) as RouteRecord[]);
  }
  resolve(p: Observation, clock: number) {
    return resolveRoute(p, this.records(p.callsign), clock);
  }
  // Reserve before sending; failures and a process crash still consume the allowance.
  // A 31-day rolling window cannot reset early at a month/billing boundary.
  private reserve(provider: RouteProvider, callsign: string, now: number): boolean {
    const settings = this.settings[provider];
    if (!settings) return false;
    return this.db
      .transaction(() => {
        const recent = this.db
          .prepare('SELECT checked,records FROM route_cache WHERE provider=? AND callsign=?')
          .get(provider, callsign) as { checked: number; records: string } | undefined;
        // Negative results and failures are cached too. Never hammer an unknown flight.
        const ttl =
          recent && (JSON.parse(recent.records) as RouteRecord[]).some((r) => r.active)
            ? 1200
            : 6 * 3600;
        if (recent && now - recent.checked < ttl) return false;
        const count = this.db
          .prepare(
            'SELECT COUNT(*) AS count, MAX(time) AS last FROM route_attempts WHERE provider=? AND time>?',
          )
          .get(provider, now - WINDOW) as { count: number; last: number | null };
        if (
          count.count >= settings.allowance ||
          (count.last !== null && now - count.last < settings.spacingSeconds)
        )
          return false;
        this.db.prepare('INSERT INTO route_attempts VALUES(?,?)').run(provider, now);
        this.db
          .prepare(
            'INSERT INTO route_cache VALUES(?,?,?,?) ON CONFLICT(provider,callsign) DO UPDATE SET checked=excluded.checked,records=excluded.records',
          )
          .run(provider, callsign, now, '[]');
        return true;
      })
      .immediate();
  }
  usage(clock: number) {
    return providers.map((provider) => ({
      provider,
      enabled: !!this.settings[provider],
      allowance: this.settings[provider]?.allowance ?? 0,
      rollingDays: 31,
      used: (
        this.db
          .prepare('SELECT COUNT(*) AS count FROM route_attempts WHERE provider=? AND time>?')
          .get(provider, clock - WINDOW) as { count: number }
      ).count,
    }));
  }
  async refresh(points: Observation[], now = Date.now() / 1000): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      for (const provider of providers) {
        const settings = this.settings[provider];
        if (!settings) continue;
        const eligible = points.filter(
          (p) =>
            p.callsign &&
            /^[A-Z0-9]{2,8}$/.test(p.callsign) &&
            now - p.time <= 30 &&
            now >= p.time - 5 &&
            // Use the second provider for missing route fields, rather than duplicate complete lookups.
            !(this.resolve(p, now).departure && this.resolve(p, now).arrival),
        );
        const point = eligible.find((p) => this.reserve(provider, p.callsign!, now));
        if (!point) continue;
        const callsign = point.callsign!;
        const url = new URL(
          provider === 'airlabs'
            ? 'https://airlabs.co/api/v9/flight'
            : 'https://api.aviationstack.com/v1/flights',
        );
        url.searchParams.set(provider === 'airlabs' ? 'api_key' : 'access_key', settings.key);
        url.searchParams.set('flight_icao', callsign);
        if (provider === 'aviationstack') url.searchParams.set('flight_status', 'active');
        try {
          const response = await this.request(url.href);
          if (!response.ok) throw new Error('Provider request failed');
          const records = parseRoutes(provider, await response.json(), callsign, now);
          this.db
            .prepare('UPDATE route_cache SET records=? WHERE provider=? AND callsign=?')
            .run(JSON.stringify(records), provider, callsign);
        } catch {
          // Never propagate transport errors: provider keys are present in request URLs.
          console.error(`${provider} route lookup unavailable; attempt counted and retry deferred`);
        }
      }
      this.db.prepare('DELETE FROM route_cache WHERE checked<?').run(now - 86400);
      this.db.prepare('DELETE FROM route_attempts WHERE time<?').run(now - WINDOW - 86400);
    } finally {
      this.busy = false;
    }
  }
}
