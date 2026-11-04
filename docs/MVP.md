# MVP objective and acceptance criteria

**Latest confirmed scope, pending route-data API access:** all available flights departing from OR arriving in Australia, regardless of present position or aircraft category. Exclude Singapore–New Zealand flights even when over Australia. See [Australia route scope and activation requirements](AUSTRALIA_ROUTE_SCOPE.md). The geographically filtered GA/business-jet deployment described below remains the active implementation until this route-aware feed is integrated; do not present it as the new filter.

## Product hypothesis

Public aircraft telemetry can reveal certain extreme descent trajectories before the last tracking observation, without an AI agent, news reports or pilot-declared emergency being required as detector inputs. The experiment does not assume every aircraft is visible or every accident detectable.

## Initial population

Australia, beginning with one 100 NM region centered near Sydney. Include fixed-wing general aviation and business jets, including private charter candidates; exclude scheduled airline operations as far as reliable metadata permits. The implemented starter ICAO-type allowlist is an approximation, labelled as **candidates** in the UI. A type such as C208 can also operate scheduled services. Every delivered record is listed; upstream type filtering can omit unknown aircraft types. Aircraft type, registration prefix, callsign or emitter size alone cannot reliably establish private operation.

## Current behavior

1. A single collector samples a provider by geography and stores successive airborne observations. Polling does not scale with browser count or aircraft count.
2. Altitude samples use their source-position timestamp proxy, not HTTP arrival spacing. At least three samples spanning two seconds are needed for regression; 35 seconds of evidence are considered. A gap over 25 seconds resets the window. Live providers do not expose an independent altitude age, which remains a material uncertainty.
3. Pressure-altitude regression estimates vertical speed. Below −3,000 ft/min enters Watch. Below −6,000 ft/min with at least three seconds of severe regression evidence enters Severe; transmitted vertical rate must corroborate when present. Missing transmitted vertical rate does not prevent classification. These fixed thresholds are demonstrator policy, not aircraft-specific safe limits.
4. A position older than 30 seconds suspends classification. Duplicate/out-of-order timestamps do not add evidence. Repeated pressure altitude with an extreme transmitted descent is identified as potentially frozen; a saturated vertical-rate field is also called out.
5. Position/progress anomalies are separate from descent severity. With at least 180 seconds of contiguous fresh observations in a 240-second window, flag movement confined within 200 m of the first point, or a travelled path over 5 km with net displacement under 3 km and under 25% of the travelled distance. These checks work without altitude. A turn alone is not sufficient, and a loiter flag is not a crash conclusion. Expected-route and arrival-delay comparisons additionally require a journey baseline; that enrichment is not yet integrated.

   Acceleration is calculated as change in successive regression estimates. It is not an independently calibrated trigger.

6. For a descending selected aircraft, terrain forecasts need GNSS height, geoid correction, ground speed/track and a usable slope. Sample SRTM90 along a constant-speed/track ray at five-second intervals through 150 seconds. Interpolate the first ground crossing; also evaluate ±20% descent rate. Suppress estimates without a crossing or valid inputs. The resulting corridor is sensitivity to assumptions, not a confidence interval, debris footprint or physical breakup model.
7. Severe in-scope live trajectories are eligible for a background forecast, at most one in flight and no more frequently than every 30 seconds per aircraft. The UI discards forecasts more than 15 observation-seconds from the displayed measurement. Manual estimates are available for descending selected/replayed aircraft. Forecasts are not notifications.

The estimate deliberately corrects GNSS ellipsoidal height with EGM96 before comparing with SRTM mean-sea-level terrain. Pressure altitude is never directly subtracted from terrain. The vertical slope still comes from pressure altitude and may differ from true vertical motion during extreme pressure changes. Quantified uncertainty remains future work.

## Success measures

| Criterion                                 | Current evidence                                                                                   | Remaining gate                                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Continuously collect public real aircraft | Regional requests and repeated Node collector polls succeeded; SQLite stores accepted observations | Multi-hour/day endurance, geographic and altitude coverage benchmark                                                             |
| Identify extreme descents                 | Authentic N722BD causal replay crosses Severe before final tracking observation                    | Held-out incidents, provider delivery latency, missing samples and polling-phase simulations                                     |
| Distinguish routine behavior              | Synthetic routine descent, level turn, glitch and gap controls pass                                | Real normal-flight corpus including landing, training, go-arounds and emergency descents; false positives per 1,000 flight-hours |
| Estimate time/ground intersection         | Datum-corrected terrain calculation exercised through UI                                           | Quantified errors, terrain sampling resolution, rapidly changing motion and held-out ground-intersection comparison              |
| Explain behavior through minimal UI       | Desktop/mobile map, replay, chart, selection, states and forecast exercised                        | Owner usability review and operational deployment                                                                                |

Do not describe the hypothesis as proven until the remaining gates have been measured. Do not label an aircraft as crashed from a descent flag or a disappearance from reception.

### Vercel viewing mode

The published Live view can obtain current positions through a stateless Vercel endpoint and accumulate real history in browser memory. It does not run an always-on collection loop when nobody is viewing. The standalone collector retains the original background-monitoring behavior. This distinction is part of the deployment boundary, not a change to the detection policy.

## Current live-only scope

The latest owner instruction supersedes earlier replay/Sydney-only UI requirements. Only Live is exposed. Australia, New Zealand and Southeast Asia are monitored through one global GA/business-jet batch type query followed by geographic-envelope filtering in `lib/coverage.ts`. This preserves the original aircraft-category scope; counts represent available matching telemetry rather than every aircraft in those countries. Historical fixtures and validation scripts remain offline research resources. The map initially fits Greater Sydney; selection can show an available route outside that view. Hosted session-history and terrain/backend limitations otherwise remain unchanged.

## Optional provider enrichment

The Aviationstack adapter can enrich existing collector observations with independently sourced route fields, identity/time validation and persistent request budgets. The owner configured `AVIATION_STACK_API_KEY` in Production. The approved private quota store is connected, and the first guarded hosted lookup succeeded. Actual route-field yield and coverage remain unverified. This is a matching foundation; it does not change discovery or activate the requested all-aircraft Australia-route population. See [provider fusion](PROVIDER_FUSION.md) for setup, budget limits and remaining gates.

## Current map presentation

The map now starts over Greater Sydney, with airplane silhouettes for every delivered aircraft. Selecting a marker or table row displays observed history and, where matched route metadata exists, a dashed great-circle preview between reference airport coordinates. The route is approximate geographic context, not a filed flight plan, intent or projected impact. Unknown endpoints remain unavailable. A separate red terrain estimate retains its existing meaning.

The ineffective type-filter checkbox has been removed; all aircraft delivered by the current upstream feed are listed. Geographic ingestion envelopes, upstream type allowlist and the pending Australia origin/destination population requirement remain unchanged by this presentation update. Provider quotas and detector/terrain numerical policy are unchanged.

## Nearby tab expansion

The owner authorized a separate address-based Nearby tab. It shows current recorded aircraft in a 50 km circle, a rolling seven-day record built from our own observations, and an evidence-gated six-hour historical estimate. It does not use a history API or fabricate an estimate during baseline collection. Collection currently runs while that location is viewed; background continuous capture is still a deployment task. See [Nearby behavior and limitations](NEARBY.md).

## Home simplification

The owner removed the estimated-time-to-ground panel (including its manual projection action) and the bottom altitude chart from Home. Current altitude, vertical speed, aircraft selection, observed tracks and anomaly analysis remain. Server-side projection calculations and any supplied automatic map overlay are unchanged; this is a presentation change.

## General monitoring overview

Home now starts with aggregate cells for the delivered feed: aircraft tracked, fresh positions (at most 30 seconds old), known routes (matched departure and destination), and unusual activity among fresh positions. These are feed counts, not viewport-only counts or complete regional traffic. Aircraft-specific information appears after marker/table selection, with an Overview action to clear it. Vertical speed is removed from the cells and list; the list shows ground speed instead. Descent calculations and anomaly policy remain active internally.

Arrival timing and a conditional ground-intersection projection are separate concepts. No arrival/landing-time feature is activated by this presentation change. A future arrival cell needs validated destination/timing data; a conditional projection must state its continued-motion assumption and must not be presented as a landing ETA. Aircraft weight alone is insufficient to infer future vertical motion, and nominal type weight must not be passed off as actual flight weight.

## Recorded future direction: aircraft only

The owner confirmed on 4 November 2026 that the broader goal is general aircraft/airspace tracking: airplanes, helicopters and future flying vehicles while airborne, including flying cars if supported telemetry becomes available. Road vehicles are explicitly excluded. Anomaly detection remains one capability, alongside map-based observation, location activity/history and aircraft details. This instruction records objectives only: no new category filters, integrations or runtime changes, and no claim of universal aircraft visibility. The authoritative future direction is maintained in [Development objectives](ROADMAP.md#confirmed-direction-broader-aircraft-and-airspace-tracking).

The owner subsequently expanded Nearby from 1 km to a fixed 50 km radius for useful live monitoring. All live/history statistics use the same radius. The new radius has isolated versioned storage; legacy narrow-area history is not a valid wider-area baseline. A subsequent owner instruction adds a compact adjustable radius, capped at 50 km; no aircraft-category selector is added.

The owner also requested metric proximity cells for a selected aircraft relative to the Nearby location. The detail page shows latest-position horizontal distance and a separately labelled current-track closest-pass estimate over ten minutes. This is not a flight plan, landing ETA or confirmed overhead prediction. See [model policy and validation](PROXIMITY.md). Displayed altitude/speed use metres/km/h; raw telemetry and detector thresholds keep their original documented units.
