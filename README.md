# Aircraft Anomaly Detection MVP

A live aircraft monitoring experiment in detecting extreme aircraft descents from public telemetry. A conventional Node service collects observations and evaluates explainable rules; a minimal web interface shows live tracks across Australia, New Zealand and Southeast Asia. Historical Learjet telemetry is retained only for offline detector validation. No AI agent or LLM is needed in the current data path.

**Status:** the live interface is deployed at [aircraft-anomaly-detection.vercel.app](https://aircraft-anomaly-detection.vercel.app). The private source repository is [therealjosemaria/AircraftAnomalyDetection](https://github.com/therealjosemaria/AircraftAnomalyDetection). The Vercel live endpoint fetches real aircraft positions across Australia, New Zealand and Southeast Asia while the view is open; the browser accumulates successive observations for analysis. Browser-closed monitoring and ground estimates still require the separate collector/terrain API. This is not a validated crash-warning system.

## Objective and boundary

**Long-term direction:** general aircraft and airspace tracking, with anomaly detection as one capability. Include airplanes, helicopters and future flying vehicles while airborne when compatible telemetry becomes available. Road-vehicle tracking is excluded. The owner requested recording this objective only; no new filters or integrations are activated. See the [confirmed aircraft-only direction](docs/ROADMAP.md#confirmed-direction-broader-aircraft-and-airspace-tracking).

Demonstrate continuous telemetry ingestion, descent-rate analysis, visible anomaly states, conditional time-to-terrain estimates and a projected ground intersection. Monitor regional envelopes across Australia, New Zealand and Southeast Asia for fixed-wing general aviation and business-jet **candidates**. Complete reception and verified private-flight classification are not claimed.

No messaging, push/email notifications, emergency-service integrations, news monitoring, agent subscriptions, user accounts or billing are implemented. Agent access and anomaly subscriptions are future objectives only.

## Implemented achievements

- Added a location-centred radius control (1–50 km) that filters shared telemetry without extra provider requests on adjustment. Aircraft details show metric distance from the Nearby location and an explicitly approximate ten-minute current-track closest pass. Existing matched airport endpoints continue to draw approximate routes. See [proximity policy](docs/PROXIMITY.md).

- Added explicit current-location buttons above Home’s zoom controls and beside Nearby’s address field. Device permission is requested only on click; Home centres the map, while Nearby reuses reverse lookup and geographic telemetry. No continuous device tracking or location analytics is added.

- Nearby live aircraft markers open a dedicated aircraft page with real-time map/track, identity, pressure altitude, ground speed, direction and existing matched route metadata. Returning restores the selected location. Aircraft pages do not spend metered metadata calls or send aircraft identifiers to analytics.

- Added Vercel Web Analytics using GUMWHEEL’s page-view-only privacy filter: approved page paths, no query strings/fragments or custom location/aircraft events. The Privacy page describes collection.

- Home opens with general monitoring counts; selecting a plane opens available aircraft details and an Overview action returns to the summary. Vertical speed, the bottom altitude chart and the manual time-to-ground panel are removed from the interface; descent analysis remains internal. Arrival timing and conditional ground projections are kept as distinct concepts.

- Added a separate [Nearby tab](https://aircraft-anomaly-detection.vercel.app/nearby) with worldwide GUMWHEEL address search/reverse lookup and compact address display, all-type geographic telemetry within 50 km, privately stored seven-day observations, recorded route segments and an evidence-gated six-hour historical estimate. Collection runs while that location is viewed; it does not provide existing seven-day coverage or a validated forecast. See [Nearby](docs/NEARBY.md).

- Added optional hosted AirLabs and Aviationstack route adapters, identity/time checks, field fusion and durable free-tier request limits in the standalone collector. The Production key and approved private quota store are connected; the first guarded lookup succeeded, while route-field/coverage checks remain pending; this does not activate the all-Australian-departures/arrivals view. See [provider integration and setup](docs/PROVIDER_FUSION.md).
- Reviewed GUMWHEEL's source in `therealjosemaria/cocowheel-webapp`, including its package manifest, contributor rules, UI standards, design tokens and deployment guide. Reused its Next.js/React/TypeScript/Leaflet/separate-Node/SQLite structure, with distinct application services and data. Updated Next.js to the patched 16.4.4 release rather than copying its older version.
- Connected to ADSB.lol's public geographic API. An initial request returned 22 aircraft within 100 NM of Sydney before airborne/quality/scope filtering. Subsequent collector polls succeeded; this is access evidence, not a coverage benchmark.
- Added a browser-independent collector with request timeouts, backoff, source-time normalization, deduplication, a rolling history, SQLite persistence and seven-day record retention. Detection runs on every accepted observation; state changes are stored locally.
- Added pressure-altitude regression, vertical-rate corroboration where available, persistence requirements and stale-position suspension. Normal descents and turns are covered by synthetic control tests.
- Added separate position/progress flags for sustained low movement and loitering, including when altitude is unavailable. Expected-route and arrival-delay checks remain dependent on destination/timing enrichment.
- Obtained an authentic ADSB.lol archive for N722BD / A9AB17 / LJ60, containing 1,028 observations on 1 November 2026. Preserved the downloaded gzip and its SHA-256.
- Built responsive live views with airplane markers, a Greater Sydney starting view, aircraft selection, conditional airport-to-airport route context, separate pressure/GNSS altitude lines, explainable states and rolling history. Historical playback is now offline validation only.
- Kept the interface visual: a map, compact information cells, action buttons, timeline and graph. Sources and limitations sit behind a small disclosure, without an introduction or explanatory panels.
- Added shared Home / How it works navigation and Privacy / Terms pages, reviewed on mobile and desktop. The live screen has no draft, research or prototype branding.
- Added a terrain intersection calculation using SRTM90 terrain and an EGM96 geoid correction for GNSS height. Severe in-scope live trajectories are eligible for automatic forecasts; the selected trajectory can also be estimated on demand. Forecasts depend on available inputs and terrain-service capacity.
- Recorded causal replay results and sampling sensitivity. These do not establish real-world warning lead time before impact.

## Run locally

Requires Node.js 22+, npm, curl and outbound HTTPS. Dependencies and the geoid grid are included or lockfile-pinned; no telemetry API key is currently needed.

```bash
npm ci
cp .env.example .env
npm run dev
```

Open the Local URL printed by Next.js (normally `http://127.0.0.1:3000`; another port is chosen if occupied). The Node API uses `127.0.0.1:5070`. `npm run dev` starts both processes; stopping it stops both. The collector keeps running while the browser is closed, as long as its process remains running.

Offline historical validation uses the bundled record. Hosted Live viewing uses the Vercel endpoint and internet access; the browser builds a rolling observation history while open. Local development and browser-closed continuous monitoring use the separate collector. Terrain estimates also need the separate terrain API and elevation service unless every required sample is already cached. The target polling delay is ten seconds **after completion** of a request, plus up to one second jitter; actual observation cadence can be slower.

Production-shaped local run, in separate terminals:

```bash
npm run build
npm run start:api
# In another terminal:
npm start
```

The API and web server bind to loopback. Private GitHub visibility does not provide web authentication. External hosting/access is a separate deployment task; see [infrastructure](docs/INFRASTRUCTURE.md).

## Verification

```bash
npm test
npm run typecheck
npm run validate:replay
npm run format:check
npm run build
```

See [verification evidence](docs/VERIFICATION.md) and the [machine-readable replay report](docs/validation/learjet-replay.json). A production build and desktop/mobile browser checks have been performed; deployment and long-duration coverage/false-positive evaluation remain outstanding.

| Replay sampling                                  | First severe detection, UTC | Seconds before final observation |
| ------------------------------------------------ | --------------------------- | -------------------------------: |
| Native archive cadence                           | 17:48:38.310                |                            54.44 |
| At least 5 seconds between retained observations | 17:48:41.210                |                            51.54 |
| At least 10 seconds                              | 17:48:54.600                |                            38.15 |
| At least 20 seconds                              | Not detected                |                                — |
| At least 30 seconds                              | Not detected                |                                — |

The final observation is 17:49:32.750 UTC. **It is not a verified impact timestamp.** Thinning selects the next actual archive observation after each spacing interval; it does not simulate all polling phases, network delay, losses or online availability. The thresholds were selected during development of this case and are not independently calibrated.

## Documentation

- [Nearby observations, address lookup and collection limits](docs/NEARBY.md)
- [MVP requirements and acceptance criteria](docs/MVP.md)
- [Infrastructure and operating behavior](docs/INFRASTRUCTURE.md)
- [Shared caches, provider budgets and production checks](docs/CACHING.md)
- [API links, access and limits](docs/API_ACCESS.md)
- [Historical case and data provenance](docs/DATA_SOURCES.md)
- [Verification and outstanding validation](docs/VERIFICATION.md)
- [Future development objectives](docs/ROADMAP.md)
- [UI conventions and owner preferences](docs/UI_STANDARDS.md)

## Data attribution

ADSB.lol telemetry/archive: [ODbL 1.0](https://www.adsb.lol/docs/open-data/api/). The bundled archive remains subject to that license, independently of this private application's source. SRTM terrain is obtained through [Open Topo Data](https://www.opentopodata.org/). The NGA EGM96 geoid grid, distributed by [PROJ-data](https://github.com/OSGeo/PROJ-data/blob/master/us_nga/us_nga_README.txt), is public domain. Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). See [full provenance](docs/DATA_SOURCES.md).

## Live-only regional expansion

The owner removed replay from the product. The site opens directly into live monitoring; no historical trace is fetched by the interface. Historical fixtures remain available to offline numerical validation only. Coverage now uses geographic envelopes spanning Australia, New Zealand (including the Chatham longitude range) and Southeast Asia, including adjacent waters. These are regional envelopes, not political boundary polygons or a claim of complete reception.

A single ADSB.lol batch type query requests the existing GA/business-jet allowlist globally, then filters observations geographically. The provider's official source documents `find_type` and the geographic endpoint's 250 NM cap: https://github.com/adsblol/api/blob/main/src/adsb_api/utils/api_v2.py. A read-only trial returned 1,884 global type matches and three regional matches; those are actual available records at that moment, not the total aircraft population. Missing transponders, receivers or type metadata can exclude aircraft. No commercial-airline scope expansion was inferred.
