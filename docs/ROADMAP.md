# Development objectives

## Confirmed direction: broader aircraft and airspace tracking

**Owner-confirmed objective, 4 November 2026:** grow beyond anomaly detection into general aircraft and airspace observation around locations. Anomaly analysis is one capability within that broader product. Keep the current product name until a later naming decision.

The long-term scope is aircraft: fixed-wing airplanes, helicopters and future flying vehicles, including flying cars while airborne if a compatible, accessible telemetry source exists. **Road vehicles and tracking cars on roads are excluded.** The owner's Tesla Roadster example expresses interest in future airborne vehicles; it does not establish that a particular model broadcasts supported telemetry or is currently trackable.

The intended experience remains a simple map, useful information cells, location-based activity/history and a dedicated page for a selected aircraft. Expand integrations around real position, altitude, speed, direction and measurement timestamps when available. Retain shared server caches, provider budgets, source provenance and explicit unavailable fields. Aircraft shape or brand alone does not determine whether we can receive its telemetry.

When future integrations are considered, verify actual aircraft/model coverage, source access, identifiers, measurement units, altitude reference, freshness and request capacity. Support different flight behavior appropriately: helicopter hovering or a routine vertical landing must not inherit fixed-wing anomaly assumptions without validation. These are future integration requirements, not features or coverage guarantees already delivered.

**Current instruction: update objectives only.** Do not add vehicle/category filters, road-vehicle feeds, accounts, provider integrations, new detection policies or other runtime changes as part of recording this direction. Home's existing regional/type feed and Nearby's current all-delivered-type geographic lookup remain unchanged. Worldwide reception is still dependent on available telemetry; “all aircraft” describes the intended breadth of aircraft categories, not guaranteed visibility of every aircraft.

## Current MVP completion work

1. Collect a real normal-flight corpus for the candidate population, with documented source permissions. Include approaches, training, holds, go-arounds and high but routine descents. Measure false positives per 1,000 flight-hours and detection latency distributions, rather than accepting a single dramatic example as validation.
2. Replay held-out incidents and model uniform polling phases, actual source delays, dropped packets, altitude freezes and source outages. Preserve failures at 20/30-second spacing as evidence when evolving policy.
3. Establish coverage by region, altitude, time and aircraft type; distinguish feed absence from aircraft absence. Expand Australia coverage only within provider capacity.
4. Enrich aircraft classification using registration, callsign/name, ICAO type and operator information. Keep confidence/unknown categories; names and type codes are useful hints but do not prove the flight is private or exclude scheduled services.
5. Extend the implemented low-movement/loitering checks with route-deviation analysis when an origin/destination or expected route is actually available. Define the denominator for a 10–20% threshold, e.g. extra distance relative to the expected route, and distinguish a great-circle proxy from an authorized flight plan. Display a measured deviation as contextual evidence; do not equate it with malicious intent or imminent crash. Destination metadata is not consistently supplied by the current position feed.
6. Improve terrain prediction with local Australian raster tiles, corridor terrain sampling, geometric vertical velocity, acceleration/turn scenarios and explicit uncertainty. Evaluate overshoot and rapidly changing tracks against held-out evidence. The current straight-track constant-rate predictor can materially overestimate time during an accelerating descent.
7. Add permitted provider adapters only after measuring whether they improve source-time freshness and coverage. Do not interleave sources simply to evade caps. Track per-field provenance and avoid counting duplicate broadcasts as independent confirmation.
8. Deploy the persistent service deliberately, then add health observation, backup/restore verification, capacity tests and access control appropriate to the audience.

## Explicitly deferred: agent connections and notifications

The owner wants future external agents to connect and receive anomaly information, including the products described in conversation as Grokbot and Dot/OpenAI agents. Those product names and integration capabilities have not been verified or selected. No account or agent endpoint is needed now.

When this is separately implemented, investigate a versioned read API, authentication, subscriptions/webhooks or another suitable event transport, replayable detection records, duplicate handling, delivery policy and rate limits. Verify each intended client's actual supported protocol first.

No notification dispatch, email/SMS, emergency integration, external-agent connection or news ingestion is in the current MVP. Local detection-state records and a visible UI state are analysis outputs, not messaging features.

## Proposed expansion: airspace around an address

The owner is exploring an address-based airspace product alongside anomaly detection: current nearby aircraft, short-horizon likely passes, historical pass counts, and possible longer-horizon estimates. Keep the current name for now. See [feasibility, verified source horizons and remaining gates](ADDRESS_AIRSPACE_FEASIBILITY.md). This discussion does not activate an address feature or restore historical replay to the existing live UI.

Prioritize geographic lookup/all-type coverage, recorded pass history and calibrated near-term predictions. Treat AirLabs' maximum ten-hour schedules as airport context; do not claim exact household overflights for 12/24 hours. Backfill and index genuine archive tracks for a seven-day history experiment before presenting counts as available. Longer forecasts require separate model validation.

The owner subsequently approved implementing Nearby as a separate tab. The first version uses our own rolling seven-day observations and a conservative, evidence-gated six-hour historical baseline; no past-history API is required. Always-on capture, flight/pass identification beyond airframe deduplication, verified receiver coverage and forecast calibration remain needed before claiming uninterrupted household forecasts. See [implementation boundary](NEARBY.md).
