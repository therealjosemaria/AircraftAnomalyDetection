# Verification record

Work completed 3 November UTC / 4 November 2026 Australia/Sydney. Local workspace: AircraftAnomalyDetection. Public upstream telemetry only; GUMWHEEL was inspected read-only and was not modified. No production aviation service or user journey was changed.

## Checks and evidence

| Boundary                      | Evidence                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type safety                   | `npm run typecheck` passed.                                                                                                                                                                                                                                                                                                                                    |
| Numeric/data-quality controls | `node --import tsx tests/telemetry.test.ts`: 16 tests passed, covering low movement, loitering, ordinary progress, routine descent, level turns, severe descent, optional reported rate, isolated altitude glitch, reception gaps, stale data, duplicate/out-of-order time, units, missing GNSS, geoid signs and the authentic replay. `npm test` also passed. |
| Production build              | `npm run build` passed with Home, How it works, Privacy and Terms statically generated; API requests are proxied to the independent Node service.                                                                                                                                                                                                              |
| Dependency audit              | `npm audit --omit=dev --json`: zero reported runtime vulnerabilities. Reference-app Next.js 16.1.0 was replaced with 16.4.4 following advisory review.                                                                                                                                                                                                         |
| Formatting                    | `npm run format:check` passed.                                                                                                                                                                                                                                                                                                                                 |
| Provider → collector          | Public regional request returned 22 aircraft before filtering. Repeated collector polls succeeded after fixing this host's HTTPS transport; native Node HTTPS timed out, while bounded curl requests worked.                                                                                                                                                   |
| Collector → storage           | SQLite inspection during the run found 483 accepted observations for 9 distinct aircraft, 18 persisted detection-state transitions and 62 cached terrain samples. This is a short local run, not a coverage/endurance claim.                                                                                                                                   |
| Replay → detector             | `npm run validate:replay` reproduces the committed report. First severe at 17:48:38.310 UTC; final observation at 17:49:32.750 UTC. No future observations enter an individual classification.                                                                                                                                                                 |
| UI → terrain API → estimate   | Clicking Show estimated path produced a ground-time estimate and dashed map projection. At approximately 17:48:57 UTC the constant-motion model estimated 84 seconds. This illustrates model behavior, not accuracy: only about 35 seconds remain to the final tracking observation, and motion was accelerating/turning.                                      |
| Playback                      | Play advanced the displayed replay clock from 17:48:57 to 17:48:59 UTC; pause, scrubbing and jump controls were exercised.                                                                                                                                                                                                                                     |
| Live API → browser            | Live aircraft rendered after Show all aircraft was enabled, with selection updating the detail cells. The initial candidate filter sometimes has zero results late at night; it does not fabricate private aircraft.                                                                                                                                           |
| Visual reference              | Inspected gumwheel.com in Chromium and its source design tokens. Applied white surfaces, navy text, restrained borders and controls, compact data cells, mobile layout and placeholder-first guidance for future inputs. Removed the introduction, explanatory blocks, redundant legends and draft/research/prototype branding from the site.                  |
| Responsive pages              | Home, How it works, Privacy and Terms reviewed at 1440px desktop and 390px mobile. No horizontal document overflow was observed; map attribution remains visible. Navigation, readable graph, disclosure and selection controls were checked.                                                                                                                  |

The first automated page-navigation check tried to scrub before the newly loaded archive was ready. The slider correctly still had its loading range; the test was corrected to wait for the archive duration before interacting. This was a check synchronization issue, not substituted flight data.

## Retained artifacts

- [Replay results](validation/learjet-replay.json)
- [Research input hashes](validation/provenance.json)
- Desktop and mobile screenshots in `docs/validation/` record the final visual review.

Runtime SQLite and logs are deliberately ignored by Git. The historical fixture and geoid grid are committed with provenance so numeric checks remain reproducible without a live telemetry connection.

## Limits still to validate

- False positives on a real normal-flight corpus; holds, training, emergency descents and approaches can legitimately meet a broad anomaly definition.
- End-to-end source delivery latency, long outages, altitude-field ages, repeated broadcasts, all polling phases, multiple incidents and coarse-cadence misses.
- Australia-wide and low-altitude coverage, verified operating category, destinations/expected routes and expected arrival times.
- Terrain-model error, acceleration/turning forecasts and uncertainty. The current result is conditional ground intersection, not a reliable impact footprint.
- Automatic severe-forecast scheduling is implemented but has not been exercised against a genuine live severe Australian descent. Tests and historical replay must not be described as that event occurring.
- Long-duration operation, deployment, capacity, backup/restore and hosted access control.
- Privacy/Terms are factual descriptions of current behavior, not a jurisdictional compliance certification. A public launch still needs the owner's legal operator/contact details and review for the actual hosting and business arrangements. No legal entity or contact address was invented.

Private GitHub source publication is separate from a verified running production deployment.

## Vercel frontend publication

The owner subsequently requested publication under the clean project name `aircraft-anomaly-detection`. Production deployment `dpl_7b59hgFF1YqCmT3xrKhsKx413V65` reached READY from source commit `acbbbf598573a1a16458b70764b4a20f0c6b0238`. The alias https://aircraft-anomaly-detection.vercel.app was assigned successfully.

Ordinary HTTPS GET checks returned 200 and the expected page titles for Home, How it works, Privacy and Terms. The deployed historical JSON also returned 200 and identified N722BD with 1,028 observations. No authentication bypass or share link was used for these successful checks. A new hosted browser-interaction review was not performed; desktop/mobile interaction evidence above is from the local production build.

Only the frontend is hosted by this release. Live collection and terrain projection still require the separate backend to be deployed and connected. The published UI must not be described as continuous hosted monitoring until that is done.

## Hosted Live fix and end-to-end retest

The initial deployment above did not provide a functioning hosted Live view. Commit `9afebc2af5ee534eb836e0933786507e3fde03cb` fixes it with a Vercel Node `/api/live` handler and real observation history accumulated in the viewer's browser. Deployment `dpl_68M8om5AJGeJL3s4ptiGUpexXReW` reached READY and serves the same clean production alias.

- Production `/api/live` returned HTTP 200, `collectionMode: viewer-session`, and three actual aircraft. None matched the starter private/general-aviation candidate filter during this check; all were visible as map context.
- Chromium visited the real published URL without bypass headers or share links. Three successful live responses arrived over approximately 21 seconds; all three aircraft changed position between the first and last response. This check used actual provider telemetry, with no mocked data or simulated movement.
- Clicking a context marker selected the aircraft and enabled Show all aircraft. The table rendered three aircraft; selected readings and map history updated.
- The hosted view was visually reviewed at 1440px desktop and 390px mobile, with no document overflow or browser runtime errors. Screenshots are retained as `validation/live-desktop.png` and `validation/live-mobile.png`.
- Three new session-history tests passed: successive snapshots accumulate measurements and derive descent, cached duplicates add no evidence, and missing aircraft become stale and expire. The 16 existing telemetry tests, typecheck, formatter and production build also passed.

This supersedes the earlier frontend-only limitation for Live viewing. Viewer sessions are not durable background collection: closing all viewers stops these hosted requests, and a reload resets local history. The independent collector is still required for browser-closed monitoring; terrain projection remains a separate backend dependency.

## Live-only regional release

Commit `4d396ad2dd2271df0476e4a5fc73422dc63fcd35`, deployment `dpl_GPmX823LLerbdN3zxrDrpp54RjKA`, removes replay from the website and expands GA/business-jet requests to Australia, New Zealand and Southeast Asia. Twenty-two tests, typecheck, production build and formatting passed. New geographic checks cover Sydney, Perth, Tasmania, Auckland, Christchurch, Chatham longitudes, Singapore, Bangkok, Jakarta and Manila, and reject unrelated continents.

A real batch query returned 1,884 global type matches and three regional matches before freshness/airborne checks. The published `/api/live` endpoint subsequently returned HTTP 200 with two eligible observations (C208 and GLEX in Australia). These numbers document actual available telemetry, not a complete count of private aircraft or a promise of dense coverage in NZ/SEA. No data was fabricated to populate the map.

Chromium verified the production site at 1440px and 390px: live observations rendered without choosing a mode; there was no Replay button, no historical-trace network request, no horizontal document overflow and no runtime error. How it works no longer describes replay or Sydney-only scope. The regional screenshots are retained in `docs/validation/regions-desktop.png` and `regions-mobile.png`. Offline historical fixtures/tests remain intact.

## AirLabs / Aviationstack matching foundation

- Added 14 synthetic provider-fusion/data-quality tests: overseas Australian arrival, non-Australian transit exclusion, unknown routes, UTC/airframe matching, stale/repeated flight safeguards, codeshares, cross-source fill/conflict, disabled credentials, network error redaction, cache suppression and durable rolling quotas across restarts/concurrent database connections.
- All 36 project tests pass, including the original numerical detector and authentic-trace controls. Typecheck, formatting and the production build pass. The sandboxed Next build initially could not parse its TypeScript subprocess output; rerunning with normal subprocess access completed successfully.
- A temporary independent collector on port 5072 returned health `ok`, one successful real ADSB.lol poll and seven available regional aircraft. All route states were `unknown`; both optional providers reported disabled and zero calls. These counts are a point-in-time check, not a coverage benchmark.
- No rendered UI component or page changed, so no new desktop/mobile visual claim is made for this backend-only addition. Existing visual evidence applies to the unchanged interface.
- Neither AirLabs nor Aviationstack has been authenticated. Free-plan field entitlement, production join yield, licensing suitability and the requested all-Australian-departures/arrivals coverage are not validated. The hosted fallback still uses the prior regional feed; new metered lookups run only in the persistent collector when explicitly enabled.

## Aviationstack-only hosted preparation — 4 November 2026 Australia/Sydney

The owner removed AirLabs and confirmed Aviationstack Free (100 requests/month, $0, HTTPS, no commercial license or overage). Vercel metadata confirms the server-only `AVIATION_STACK_API_KEY` in Production; its value was not displayed or exported. The application uses that exact name. No authenticated Aviationstack call has run yet.

All 41 tests pass, including six new hosted concurrency/failure/budget controls and the retained numeric/historical controls. Typecheck, formatting and production build pass. Runtime dependency audit reports zero vulnerabilities after selecting the compatible patched Vercel configuration dependency. No rendered UI component changed.

The hosted route now accepts optional enrichment only behind a durable private Blob budget. Missing storage returns `storage-required` while preserving ADSB.lol telemetry. Automatic approval review rejected creation of `aircraft-anomaly-state` because persistent storage and possible usage charges require explicit approval; no resource was created and the action was not retried. Actual account response fields, Blob API integration and production matching therefore remain unverified. The unit tests use synthetic records and an explicit in-memory CAS test double; they do not establish a real storage connection.

Production deployment `dpl_95QZypY5uPcLauvfHdZ9gwxHr8vg` reached READY from `c3bed93b9ba264e44f6c6cf64e5c18e0fee0ef8f`, at https://aircraft-anomaly-detection.vercel.app. An ordinary public `/api/live` request returned HTTP 200, four real regional aircraft and `routeProvider: { provider: "aviationstack", status: "storage-required", keyConfigured: true }`. This verifies runtime key presence and the fail-closed storage gate, not key validity or provider access. No share link, protection bypass or access-control change was used.

Production Chromium checks at 1440×1000 and 390×844 showed a rendered map, no page JavaScript errors and no document horizontal overflow. Screenshots were visually inspected; the existing map/compact-cell interface remained unchanged. The four-aircraft count is a point-in-time source observation. No browser or collector process was left running by these checks.

## Approved shared storage and first hosted lookup — 4 November 2026 Australia/Sydney

The owner explicitly approved creating the private store. `aircraft-anomaly-state` (`store_zZjcIha5pd9arc7R`, Sydney `syd1`, private access) was created and connected to the Aircraft Anomaly Detection project. The injected `BLOB_READ_WRITE_TOKEN` was confirmed by metadata; its value was not displayed or exported. No second store, public store, site protection change, provider plan upgrade or automatic top-up was created.

Deployment `dpl_Bc6bSs3Kfoo5dhfQbMvCTiKJUwPx`, source `d89a1f274536b24928be382432660fec4086ff09`, reached READY at https://aircraft-anomaly-detection.vercel.app after the environment update. Public `/api/live` returned HTTP 200 and five real regional observations. `routeProvider` reported `status: "ok"`, `used: 1`, `allowance: 90`, `rollingDays: 31`, and `lastAttempt: 1793723344.502`. This exercises the private Blob read, atomic reservation, Aviationstack request and final-state write. Three simultaneous follow-up live requests each reported HTTP 200 and usage still one, with five observations; they did not consume additional provider requests.

All five sample aircraft had unknown route matches. This is not evidence of complete departure/arrival fields or Australian route coverage. No further provider request was forced around the 12-hour spacing rule. The existing regional type/geography population and rendered UI are unchanged. Source code and its prior 41 passing tests/build remain unchanged by this configuration activation; no numerical policy or historical validation data changed.

## Australia starting view, airplane markers and selected routes

The initial map now fits mainland Australia and Tasmania with fractional zoom, instead of the combined AU/NZ/SEA bounds that produced a world view. Every delivered aircraft uses a heading-oriented SVG plane silhouette and can be selected by marker or table row. The ineffective “Show all aircraft” control and redundant client type restriction were removed; the upstream feed population did not change.

Selection draws observed history and, where matched endpoint metadata and reference coordinates exist, a dashed great-circle airport-to-airport approximation with airport codes. Unknown/conflicting endpoints do not acquire an invented route. The reference coordinates were derived from the already-preserved OurAirports CSV checksum; the original retrieval time is retained. Coordinates stay out of detector history and historical fixtures. The optional terrain ray retains separate styling and its previous numerical behavior.

All 46 tests, typecheck, formatting and production build pass. Five numeric/data-quality controls cover the Australia bounds, endpoint preservation, Pacific date-line continuity, invalid/unknown/ambiguous endpoints and country-reference coordinate hydration without modifying observations. React checks covered stable selection callbacks, cached visible history and keeping large reference data server-side.

Local Chromium at 1440×1000 and 390×844 verified two SVG plane markers, both provided aircraft listed (including a synthetic A320 outside the previous client filter), no obsolete checkbox, no airport line before explicit selection, a selected SYD–MEL dashed route with two airport labels, and clearing the line when switching to an unknown route. Desktop live polling preserved a manual zoom change. Both layouts had no page JavaScript errors or horizontal document overflow. The initial Australia viewport and selected-route screenshots were visually inspected. These route scenarios used explicitly synthetic browser-only controls on the local site; no synthetic aircraft or route record was added to the live feed, repository flight data or historical validation. Initial tiles were also checked after settling at full opacity.

The production feed's actual route yield remains limited; an unknown route still shows “Route unavailable” on selection. No additional Aviationstack request was forced to obtain a visual example.

Initial map deployment `dpl_9u9K6U5V5fYQZYZSBdhfTr8sFwiU` reached READY from `944c4e77c438042cb6186454c2a36a0f57c52c5d`. Production Chromium at both desktop/mobile sizes rendered four real aircraft as SVG planes, no checkbox, a working row selection with the honest unknown-route state, no page errors and no horizontal overflow. Public `/api/live` remained HTTP 200 with Aviationstack usage still one across deployment. Its stale observations were visibly marked delayed rather than silently treated as fresh. During final visual review, removing the marker drop-shadow restored clear basemap contrast; that unnecessary filter was removed before the final release. Known-route visual validation remains the separate explicitly synthetic local control, because no real matched route was available.

Final deployment `dpl_GWJz28anYWvtDeZ59ctbEWAxYnLs` reached READY from `ac02009e84cf49ebb99f14e7fafccf2046a28522`. Final production checks at 1440px and 390px confirmed the marker filter is absent, six real SVG plane markers rendered, direct clicks on visible airplane markers selected their details, no page JavaScript errors and no horizontal document overflow. The final desktop/mobile screenshots were visually inspected. The aircraft count is a momentary feed observation, not complete Australian traffic. All temporary local preview/browser processes were stopped.

## Sydney view, product name and live recovery

The owner requested the text-only name Aircraft Anomaly Detection and a Greater Sydney initial view. Header icon and old product name were removed from rendered pages and metadata. View bounds cover central Sydney, Penrith, Windsor and Campbelltown; this is a viewport change, not a claim that all observed aircraft depart or arrive in Sydney.

The initial remote diagnostic was blocked by an approval-review refresh-token authentication failure. On the user-requested retry, production `/api/live` returned HTTP 200 with 108 observations; no grouped runtime errors were reported. Direct source checks returned 973 global type matches and 79 Sydney-circle records with source snapshot ages around 1–2 seconds. The reported outage was not reproduced, so its original cause is unconfirmed.

Code inspection identified a recovery gap: a stale cached snapshot or transient transport error immediately produced a 503. The hosted fetch now tries one fresh uncached request after a failed/stale cached attempt, while respecting rate-limit and explicit Retry-After responses. Persistent failure still returns 503 and never inserts stale points as fresh evidence. Sanitized reason codes make future outages diagnosable. Four added controls verify stale-cache recovery, transport recovery, rate-limit preservation and bounded persistent failure. Existing numeric/historical controls remain intact.

The Sydney/name/live recovery release reached READY as `dpl_7ugaUA9iLWqeRoEgSggrKYHHt4hc`. The owner then restored AirLabs and configured `AIR_LABS_API_KEY` in Production. The hosted integration now uses separate provider budget documents in the existing approved private store; Aviationstack's document and spent requests are preserved. Added controls verify AirLabs concurrency and hourly spacing independently of Aviationstack, plus conservative handling of limited fields and compatible cross-provider enrichment. Actual field availability is evaluated separately from successful API access.

Final combined release `dpl_DXnxtTEYtC8iT9Qxxgt6XCsGJSzR` reached READY from `eb39e3766cbd56c3ea9b211e0edcc34e956cca50`. Public `/api/live` returned HTTP 200 and 102 real observations. Aviationstack preserved its existing usage of one request. AirLabs recorded one attempt against its separate 900 allowance and returned HTTP 200 with error code `not_found`; that sample has no route metadata and was not fabricated. The optional route lookup failure did not block live telemetry. All 52 tests, typecheck, format check and production build pass.

Production desktop (1440px) and mobile (390px) checks confirmed the text-only Aircraft Anomaly Detection name, no header icon, no horizontal overflow, and the Sydney metro viewport. The screenshots were visually inspected and show Sydney, Parramatta, Penrith, Campbelltown and surrounding districts. The observed fleet count remains the broader feed count, not a Sydney departure/destination count. The original transient outage was not reproduced, so recovery hardening is verified by controlled failure tests rather than a claimed confirmed upstream root cause.

## Nearby tab and observed-history foundation

The owner requested an address-based tab with current activity, a six-hour estimate, seven-day self-collected history and recorded route segments through our own endpoints. Implemented `/nearby`, POST `/api/places`, `/api/nearby` and `/api/nearby-history`, using the existing approved private store. Home remains separate. GUMWHEEL/Geoapify geocoding uses explicit submitted searches and coordinate reverse lookup, caching and a shared two-second throttle. Its compact-address formatter preserves full source labels and coordinates. No new provider key, paid subscription or storage store was created.

Counts are distinct observed airframes within 1 km, not complete flight/pass counts. Capture occurs once a minute while the location is viewed. The six-hour historical baseline is withheld until three comparable windows each have 90% recorded-minute coverage. Seven-day statistics prune on update; inactive files have no scheduled deletion yet. Route reconstruction retains original source coordinates/timestamps, separates gaps over 90 seconds, keeps isolated points as dots and marks payload truncation. This does not turn airport schedules into household predictions or use fabricated historical points.

All 57 numeric/data-quality tests, typecheck, formatting and the production build pass. Local production Chromium checks at 1440×1000 and 390×844 exercised coordinate selection, aircraft rendering, the insufficient-baseline state, 24-hour/seven-day history requests and recorded-segment selection. Neither view had page errors or horizontal overflow; desktop/live and mobile/history screenshots were visually inspected. Those route/count controls intercepted browser requests with explicitly synthetic samples, never written into provider data or production storage. GUMWHEEL's public search and reverse endpoints independently returned authentic Opera House / Macquarie Street address results. Production activation and storage verification are recorded below after release.
