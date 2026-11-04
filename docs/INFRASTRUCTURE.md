# Infrastructure

## Reference and implementation

The reference is [GUMWHEEL / cocowheel-webapp](https://github.com/therealjosemaria/cocowheel-webapp), not a repository named Gumwheel. Its source confirmed Next.js, React, TypeScript, Leaflet, a separate Node API and SQLite on a persistent host. This project shares that structural approach with independent names, ports and storage. It does not modify or reuse GUMWHEEL's database, credentials, tunnel, processes or application features.

```mermaid
flowchart LR
  ADSB[ADSB.lol regional API] --> COLLECT[Persistent Node collector]
  COLLECT --> RULES[Normalize / history / descent rules]
  RULES --> DB[(Local SQLite / WAL)]
  RULES --> TERRAIN[SRTM90 + EGM96 projection]
  TOPO[Open Topo Data] --> TERRAIN
  TERRAIN --> API[Node read API / loopback 5070]
  DB --> API
  API --> PROXY[Next.js same-origin API proxy]
  PROXY --> UI[React / Leaflet interface]
  ARCHIVE[Bundled authentic ADSB.lol trace] --> UI
  ARCHIVE --> REPLAY[Causal replay validation]
```

## Boundaries and layout

| Path                       | Responsibility                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `app/`                     | Minimal UI and global visual tokens                                                                           |
| `components/FlightMap.tsx` | Browser-only Leaflet map, markers, observed path and conditional projection                                   |
| `lib/telemetry.ts`         | Shared normalization, sample handling, type candidates, replay decoder and deterministic policy               |
| `server/index.ts`          | Independent collector, transactional persistence, background detection/forecast orchestration, read endpoints |
| `server/terrain.ts`        | Terrain request budget/cache, geoid sampling and projected terrain intersection                               |
| `server/http.ts`           | Bounded public HTTPS requests with status/header preservation                                                 |
| `scripts/`                 | Combined development launcher and reproducible replay report                                                  |
| `data/research/`           | Preserved historical gzip and public geoid grid                                                               |
| `public/data/`             | Browser-readable original decoded trace                                                                       |
| `data/runtime/`            | Ignored SQLite database, journal and terrain cache                                                            |
| `tests/`                   | Numerical and data-quality controls                                                                           |
| `docs/`                    | Objective, access, provenance, validation and roadmap                                                         |

The frontend does not write SQLite. The Node API performs reads from the same connection used by the single writer. Duplicate API processes must not run against one deployment. Recovery loads the last ten minutes of observation history from SQLite; provider health only becomes current after a new successful poll. State-transition rows include the policy version and evidence.

## Collection, failure behavior and storage

- Default regional center `−33.95, 151.18`, radius `100 NM`. Configurable through `.env` or process environment. Node loads `.env` when present; explicit environment values retain precedence.
- Target collection delay: ten seconds after request completion plus zero-to-one-second jitter. Configured minimum is five seconds. One request at a time; API request limits may require slower settings.
- Curl HTTPS transport defaults to a 15-second maximum and bounded 5 MB response. Curl was needed because native Node HTTPS timed out on this host while curl succeeded. Set `AIRCRAFT_HTTP_TRANSPORT=fetch` where native Node HTTPS is supported; its timeout is 12 seconds.
- Failures retain old observations with explicit stale states. Backoff doubles after successive failures up to 300 seconds and honors a larger numeric `Retry-After`. No quota-avoidance behavior, account rotation or higher-frequency fallback is implemented.
- SQLite uses WAL and `(icao,time)` uniqueness. Observation and transition records older than seven days are deleted after successful polls. Terrain cache persists, rounded to four decimal coordinate places; this is a point cache, not a full terrain raster.
- Terrain API calls are bounded to 31 samples and 950 attempts/day, persisted by UTC date. A single-process in-flight gate plus 1.1-second spacing prevents concurrent public elevation requests. Missing terrain suppresses the estimate. Multiple replicas would need a shared/distributed rate limiter.
- Severe automatic forecasts are opportunistic, one at a time, with 30-second per-aircraft eligibility spacing. API ingestion continues while a forecast awaits terrain. Forecasts live in memory and are regenerated after restart; observation/elevation history is persistent.

## Read endpoints

| Endpoint                                          | Behavior                                                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                                 | Collector status, last-success time, last error and successful-poll count; JSON `status` may be degraded even with HTTP 200 |
| `GET /api/live`                                   | Latest positions, rolling histories, current analysis, type candidates, available forecast, health and region               |
| `GET /api/projection?icao=<hex>`                  | Selected live aircraft projection; stale data suppresses forecasting                                                        |
| `GET /api/projection?mode=replay&index=<integer>` | Reconstructs history only through that original archive index, then estimates current trajectory                            |

Only GET is accepted. Invalid identifiers/indices return 400, unknown aircraft return 404, unknown endpoints 404 and unavailable terrain 503 with a reason. These are local application endpoints, not an agent subscription API. No authentication is implemented, so keep both servers private/loopback until a deliberate access design is deployed.

## Hosting and growth plan

Current deployment: the Next.js interface is published on Vercel as `aircraft-anomaly-detection`, at https://aircraft-anomaly-detection.vercel.app. Its initial production deployment is `dpl_7b59hgFF1YqCmT3xrKhsKx413V65`, built from commit `acbbbf598573a1a16458b70764b4a20f0c6b0238`, in team `josemosciaros-projects`. Vercel reports READY. Default project protection settings were retained; the clean alias returned HTTP 200 through an ordinary unauthenticated request. No share link was created or access-control setting weakened.

The initial deployment included bundled recorded telemetry and client-side replay/detection, but its default loopback rewrite left Live and terrain estimates unavailable. The Hosted Live view correction below supersedes that boundary for Live viewing. The standalone collector, durable SQLite state and terrain API still require an always-on host; configure `AIRCRAFT_API_URL` when that backend is available.

Keep the persistent collector on an always-on Node host with a persistent volume. A Raspberry Pi, small VM or long-running container can support an initial region; capacity is not yet benchmarked. The Next.js frontend may share that host or use separate hosting with a private connection to the API. Do not place the collector inside short-lived serverless page requests or minute-granularity cron jobs.

Sites was evaluated for the requested UI workflow, but its Worker runtime cannot directly host this persistent Node/SQLite collector. The runnable source follows the user-requested GUMWHEEL stack instead; no Sites deployment was created.

Scale in this order: measure source coverage and costs; improve classification; tune/validate the detector; obtain provider permission/capacity for more geography; add source adapters with provenance and deduplication; then migrate storage to partitioned Postgres/PostGIS and a shared limiter when measured volume warrants it. Multiple websites can repeat the same underlying broadcast: more HTTP responses are not automatically more independent or fresher evidence. Preserve original source timestamps and altitude references when merging.

A Vercel project and production frontend deployment were created at the owner's request. No domain purchase, backend hosting purchase or change to other projects' production services was performed.

## Hosted Live view correction

The initial frontend-only release left Live pointing to an unreachable loopback collector. `/api/live` now has an explicit Next.js Node route: if `AIRCRAFT_API_URL` is configured it proxies that collector; local development otherwise uses port 5070; on Vercel without a backend it fetches ADSB.lol directly. The public upstream request uses Next's shared data cache with a ten-second revalidation interval, a 12-second timeout, source timestamp validation and explicit 503 responses on failure. Cache reuse is best-effort, not a contractual provider quota guarantee.

The browser polls every ten seconds after request completion and merges genuine source-timestamped observations in memory. Duplicate cached samples do not add evidence; stale aircraft are labelled and expire after ten minutes. Reloading starts a fresh session. This fixes the hosted live demonstration without claiming browser-closed collection or durable Vercel history. The independent persistent Node collector remains available for that purpose.

All observed aircraft appear as map context, with the candidate filter still controlling the default list. The obsolete list filter was subsequently removed; every delivered aircraft is inspectable. No aircraft positions are simulated. Terrain projection remains dependent on the separate API.

## Current live-only scope

The latest owner instruction supersedes earlier replay/Sydney-only UI requirements. Only Live is exposed. Australia, New Zealand and Southeast Asia are monitored through one global GA/business-jet batch type query followed by geographic-envelope filtering in `lib/coverage.ts`. This preserves the original aircraft-category scope; counts represent available matching telemetry rather than every aircraft in those countries. Historical fixtures and validation scripts remain offline research resources. The map now starts over Australia; the broader ingestion envelopes remain unchanged. Hosted session-history and terrain/backend limitations otherwise remain unchanged.

## Provider matching and durable quotas

`server/routes.ts` adds optional Aviationstack lookups to the persistent collector; `server/route-blob.ts` prepares the Vercel path with a shared atomic request budget. AirLabs has been removed. `lib/routes.ts` holds normalized route evidence and conservative joining/Australia inclusion decisions. `data/reference/` holds the public-domain airport-country lookup and source checksum. The frontend's current response can carry `route` metadata without replacing telemetry history or numeric detector inputs.

Route requests run separately from telemetry collection. SQLite immediate transactions reserve usage before sending and enforce provider-wide spacing, a rolling 31-day allowance and query-cache suppression across restarts/concurrent connections. Standalone browser requests only read collected state. In hosted mode a live request may initiate a lookup only after the shared budget reservation succeeds; browser count cannot increase authorized spending. Keys remain server-side; missing shared storage suspends hosted lookups. See [provider fusion](PROVIDER_FUSION.md). The existing regional population is unchanged. The Vercel route now reports provider readiness while actual account fields await storage activation.

The hosted telemetry request now uses `server/live-source.ts`: a shared ten-second cached request, with one uncached recovery attempt on stale/invalid snapshots, transport errors or server errors without Retry-After. Rate limits and explicit retry delays return immediately; stale data never bypasses normalization. Optional route-service failures retain their independent handling. The product header is text-only Aircraft Anomaly Detection; its default viewport is Greater Sydney.
