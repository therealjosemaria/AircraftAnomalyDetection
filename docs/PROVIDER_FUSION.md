# Combining route providers with live telemetry

## Implemented foundation

The standalone Node collector can now enrich real ADSB.lol observations using AirLabs and Aviationstack. Both adapters query a single ICAO flight callsign; route fields are independent of the telemetry sample. Neither adapter supplies altitude evidence to the detector. The Vercel-only fallback does not call these metered services.

| Source        | Role                                                                                          | Access                                                                                                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADSB.lol      | ICAO24, callsign, position, barometric/GNSS altitude, speed, track and reported vertical rate | Existing public endpoint; no key                                                                                                                                                         |
| AirLabs       | Departure/arrival and flight identity/status where the account returns them                   | [Create account](https://airlabs.co/signup), [single-flight documentation](https://airlabs.co/docs/flight)                                                                               |
| Aviationstack | Alternative departure/arrival and flight identity/status                                      | [Free account](https://aviationstack.com/signup/free), [pricing](https://aviationstack.com/pricing), [API documentation](https://docs.apilayer.com/aviationstack/docs/api-documentation) |
| OurAirports   | Airport code → country reference                                                              | [Public-domain downloads](https://ourairports.com/data/); local checksum manifest in `data/reference/`                                                                                   |

AirLabs advertises 1,000 free requests/month on its [official comparison page](https://airlabs.co/OAG-Airline-Schedules-Database-API); actual dashboard entitlements must be checked. Its single-flight docs label departure/arrival IATA codes as free, while some identity, timing, status and altitude fields are not explicitly marked free. A free response may therefore lack enough information for a safe join. Aviationstack currently lists 100 requests/month and non-commercial use on Free. Neither free account has been authenticated or tested here. No commercial-use entitlement or nationwide coverage is claimed.

## Joining records

- Preserve the broadcast callsign after trimming/uppercasing. Query each route provider by that ICAO callsign. Do not guess an IATA number, map a codeshare to its operator without evidence, or identify private operation from a callsign.
- Require active/en-route status and either matching airframe identity or an explicit UTC flight window containing the observation. Reject contradictory airframe identifiers, stale source updates, stale retrievals and explicitly contradictory timing. Unzoned local airport times are not treated as UTC.
- Route evidence expires after 20 minutes. A source update, when available, must also be within 20 minutes. This is slower metadata; telemetry retains its existing 30-second freshness gate and source timestamps.
- Retain each provider's identity, fetch time, source update time, airport identifiers and scheduled UTC times. The single-flight API's closest result is not automatically accepted as the current leg.
- Fill missing departure/arrival fields from matching records. Contradictory airport or country values produce `conflict` with Australian relevance `unknown`; a provider preference must not silently overwrite them.
- Match airport countries against an authentic OurAirports reference, never aircraft nationality or current coordinates. Australian departure OR arrival → `include`; two known non-Australian endpoints → `exclude`; insufficient evidence → `unknown`.
- Return the result under each aircraft's `route` field in the collector `/api/live`. Browser merges retain the current response's route metadata; they do not turn it into an altitude observation. The existing minimal UI has not acquired extra headings or panels.

## Free-tier budget and cache

`server/routes.ts` stores normalized route records and request reservations in the existing persistent SQLite database. Reservations occur in an immediate transaction before network access. Concurrent collector connections and restarts cannot reset the counter. Failed calls consume a reservation; error logs omit URLs/keys. Positive evidence expires after 20 minutes; failed/empty/inactive lookups are suppressed for six hours. Cached stale records are rejected, not presented as current.

Defaults are deliberately below advertised allocations:

| Provider      | Hard allowance in any rolling 31 days | Minimum spacing across all aircraft |
| ------------- | ------------------------------------: | ----------------------------------- |
| AirLabs       |                          900 attempts | 1 hour                              |
| Aviationstack |                           90 attempts | 12 hours                            |

The second provider fills incomplete route records rather than querying every already-complete match. Quota exhaustion stops calls and leaves unmatched flights unknown. No account rotation, auto-top-up, purchase or quota bypass is implemented. Allowances can be lowered to the remaining allocation; dedicated project keys are needed because the local counter cannot see external usage. Losing/replacing the database loses budget history: restore it or set allowances to zero until the provider's allowance is independently checked. These limits are a subset demonstration, not sufficient route data for every Australian flight.

## Activation and deployment boundary

No keys are configured, no authenticated provider queries have run, and provider enrichment is disabled by default. Add server-only settings to the persistent collector's ignored `.env`:

```dotenv
ROUTE_PROVIDERS_ENABLED=1
AIRLABS_API_KEY=<AirLabs dashboard key>
AVIATIONSTACK_API_KEY=<Aviationstack dashboard key>
AIRLABS_REQUEST_ALLOWANCE=900
AVIATIONSTACK_REQUEST_ALLOWANCE=90
```

Never use `NEXT_PUBLIC_` variables or commit credentials. `AIRCRAFT_API_URL` connects the web app to the collector once it has a reachable deployment. Adding provider keys to Vercel alone does not activate this collector. Serverless deployment of the metered adapters requires a shared durable budget/cache; process memory or per-browser counters are insufficient.

The active production feed remains the regional GA/business-jet batch. Enrichment of those observed aircraft does not discover every airline or flight outside the region. The full Australia-origin/destination mode still needs authenticated account field verification, a quota-bounded airport/flight discovery strategy, global callsign telemetry queries, and removal of the UI type restriction for that mode. Do not relabel the current regional population as all Australian departures/arrivals. No extra paid infrastructure was provisioned.

## Reproduce reference and validation

Download the original CSV from the source URL recorded in `data/reference/airport-provenance.json`, then run `python3 scripts/build-airport-countries.py /path/to/airports.csv`. The script omits closed airports and ambiguous country mappings. The snapshot is not a flight-route database or a complete accuracy guarantee.

Run `node --import tsx tests/routes.test.ts` for joining, missing fields, conflicts, repeated-flight safeguards, provider fallback, cache/budget behavior, restart/concurrent-connection persistence and credential redaction. Tests use explicit synthetic provider records, not purported historical flight records. Actual free-plan availability, join yield and route coverage remain unverified until account access is available.
