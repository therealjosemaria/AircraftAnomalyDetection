# Development objectives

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
