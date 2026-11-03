# Australia departures and arrivals

The owner confirmed the next scope: include flights whose departure OR destination is in Australia. Include all available aircraft categories, including passenger airlines and cargo; remove the GA/business-jet allowlist for this view. Current position is not the inclusion rule.

| Example                                            | Include?                                         |
| -------------------------------------------------- | ------------------------------------------------ |
| Sydney → Melbourne                                 | Yes                                              |
| Singapore → Sydney, currently over Indonesia       | Yes                                              |
| Sydney → London, currently outside Australia       | Yes                                              |
| Singapore → Auckland, crossing Australian airspace | No                                               |
| Unknown departure and destination                  | Unclassified; do not assume Australian relevance |

## Verified API capability

Flightradar24's official live full endpoint accepts a country code and direction in its `airports` filter. The requested query is:

```text
GET https://fr24api.flightradar24.com/api/live/flight-positions/full?airports=both:AU
Accept: application/json
Accept-Version: v1
Authorization: Bearer <server-side FR24_API_TOKEN>
```

Do not add a geographic bounding box, aircraft-type allowlist or airline-nationality filter: each would incorrectly exclude some qualifying flights. Use the provider's country/airport matching rather than guessing from aircraft registration or current coordinates. Origin/destination, data source and source timestamps must remain explicit. Missing routes and provider coverage still prevent a completeness guarantee.

Official sources checked 4 November 2026 Australia/Sydney:

- [Endpoint documentation and airport-country direction filters](https://fr24api.flightradar24.com/docs/endpoints)
- [Account setup and token generation](https://fr24api.flightradar24.com/docs/getting-started)
- [API portal](https://fr24api.flightradar24.com/)
- [Token management](https://fr24api.flightradar24.com/key-management)
- [API subscriptions and credits](https://fr24api.flightradar24.com/subscriptions-and-credits)
- [Storage rules](https://fr24api.flightradar24.com/docs/storage-rules)

The API subscription is separate from a normal Flightradar24 website subscription. It consumes credits; permitted response count, request rate and credit cost need to be checked against the selected plan before continuous use. Do not enable automated top-ups or purchase a plan without owner action. FR24 API data has its own terms, including a 30-day maximum raw-data retention period; do not apply ADSB.lol's ODbL label to it. Sandbox replies are static and ignore filters, so they cannot validate real Australia traffic counts or live movement.

## Activation boundary

This is the confirmed requirement and a verified provider capability, **not an implemented or activated production filter**. The current site remains the previous AU/NZ/SEA geographic GA/business-jet feed. Its few matches are not Australia's total flying population.

The owner has been asked to create a token and configure it as the server-only Production variable `FR24_API_TOKEN` in Vercel. Do not put it in a browser variable, commit, screenshot or documentation. Once credentials and plan capacity are available, implement the adapter, remove the client-side private-type restriction for this mode, show actual origin/destination fields, update source attribution and verify real inbound/outbound examples before publishing this scope as active.

## Owner-selected free-tier approach

The owner chose Aviationstack Free combined with ADSB.lol, then removed AirLabs. `AVIATION_STACK_API_KEY` is configured in Vercel Production. FR24 is not required. The adapter and both local/hosted quota paths are implemented; the owner approved shared private storage, and the first guarded hosted lookup succeeded. No route join was confirmed for the observed sample. See [provider enrichment](PROVIDER_FUSION.md). All-aircraft discovery and coverage verification remain outstanding, so the regional production population has not been relabeled.
