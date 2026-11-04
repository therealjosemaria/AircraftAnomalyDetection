# Aviationstack route enrichment

## Current provider choice

The owner selected Aviationstack Free: **100 requests/month, $0/month, HTTPS and Real-Time Flights, no commercial license or overage**. The owner subsequently restored AirLabs Free (1,000 requests/month, personal use and limited data) and configured `AIR_LABS_API_KEY`. Both hosted adapters now share the approved private store with independent budget documents.

The Real-Time Flights `/v1/flights` response can contain departure and arrival airports. This does not require the separate paid Airline Routes endpoint. The first authenticated lookup succeeded; populated route fields and usable matching coverage remain unverified for the observed sample. The plan's “Full Aviation Data” label does not establish that every record includes aircraft identity, position or altitude. ADSB.lol remains the frequent telemetry source.

Links: [account dashboard](https://aviationstack.com/login), [pricing](https://aviationstack.com/pricing), [API reference](https://docs.apilayer.com/aviationstack/docs/api-documentation), [official endpoint overview](https://aviationstack.com/llms.txt).

## Server configuration

Use the owner's exact name, `AVIATION_STACK_API_KEY`. Production variable metadata was confirmed in the Vercel project without displaying or exporting its value. No browser/public key variable is used. The first guarded Production lookup returned a successful provider result. No sample aircraft had a confirmed route join, so usable field availability and matching coverage are still unverified.

The standalone collector is opt-in with `ROUTE_PROVIDERS_ENABLED=1`. The Vercel route is eligible only in Production, with the key and shared state storage available; `ROUTE_PROVIDERS_ENABLED=0` explicitly disables it. Preview deployments cannot spend the Production quota.

```dotenv
AVIATION_STACK_API_KEY=<server-only dashboard key>
AVIATION_STACK_REQUEST_ALLOWANCE=90
```

No key is needed for the existing ADSB.lol telemetry feed.

## Quota and cache

The default hard allowance is 90 attempts in a rolling 31-day window, with at least 12 hours between attempts across all aircraft. This spacing permits roughly two lookups/day, not continuous route discovery. A lower allowance can reflect remaining account capacity. Failed calls and crashes after reservation are counted. No top-up, upgrade, purchase, account rotation or quota bypass is implemented.

Local collection uses SQLite immediate transactions. Vercel uses a private Blob state document and conditional ETag writes: read the latest state without cache, reserve the attempt atomically, then contact Aviationstack. Only the reservation winner sends a request. A short Next data cache reduces ordinary storage reads but never authorizes provider spending. State or storage failure suspends lookups while live ADSB.lol continues. No durable storage means `storage-required` and zero metered calls.

The owner explicitly approved creating the private Vercel Blob store `aircraft-anomaly-state` after the initial automatic review rejection. Store `store_zZjcIha5pd9arc7R` is now connected only to this project, in Sydney (`syd1`), with private access and an injected server-only `BLOB_READ_WRITE_TOKEN`. The token value was not displayed or exported. No site access setting changed. Blob has [included Hobby limits and usage-based Pro pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing); $0 storage cost on the owner's team is not assumed. The document uses approximately two writes per provider attempt. Ordinary reads are cached for five minutes; storage traffic still depends on visitors, regions and cache behavior.

Production reports one attempt used, allowance 90 per rolling 31 days and status `ok`. Three simultaneous follow-up requests each reported the same usage of one, confirming live refreshes did not spend extra requests. This verifies deployed storage reservation/finalization and the provider call path; it does not establish useful route matches or national coverage.

Use one budget authority for this provider account: hosted Blob or standalone SQLite. Do not enable independent collectors with the same account allocation. Restore budget history if storage is replaced; otherwise leave the allowance zero until actual provider capacity is checked. External dashboard/manual usage is not visible to the application's counter.

## Matching and provenance

- Query by the observed ICAO flight callsign. Do not guess IATA flight numbers or map codeshares without evidence.
- Require active status plus a matching airframe or explicit UTC flight window. Reject contradictory identifiers/times and stale metadata. Unzoned local times are not UTC.
- Retain provider identity, retrieval time, source update time when present, airport codes and scheduled UTC times. Route evidence expires after 20 minutes; stale cached data never becomes current telemetry.
- Use the public-domain [OurAirports country reference](https://ourairports.com/data/), with the source checksum and rebuild script in this repository. Australian departure OR arrival qualifies; two known foreign endpoints exclude; missing/conflicting evidence remains unknown.
- Include matched fields under `route` in the existing live API. They do not modify real altitude samples or numeric detector policy. The minimal rendered interface has no additional panels or headings.

## Coverage boundary

The active population remains the AU/NZ/SEA GA/business-jet type query. A route lookup enriches an already-observed aircraft; it does not discover every airline or every aircraft outside that query. Full Australia departure/destination coverage still requires a suitable quota-bounded discovery strategy, real field verification and a corresponding UI population change. The free plan and this partial matching implementation do not establish national coverage.

## Reproducible checks

`tests/routes.test.ts` checks parsing, current-leg matching, country selection, stale/unknown/conflicting records, SQLite persistence and credential redaction. `tests/hosted-routes.test.ts` exercises concurrent reservation, restart/spacing behavior, allowance exhaustion, clock rollback, failure accounting and storage failure before any provider call. Provider fixtures are explicitly synthetic controls, not historical flight evidence. Actual provider access and shared storage are active; production join yield remains unverified because the observed aircraft had no confirmed route match.

The private Blob CAS implementation follows [conditional writes and consistent reads](https://vercel.com/docs/vercel-blob/using-blob-sdk). The pinned SDK uses an updated compatible Vercel configuration dependency to remove a transitive vulnerability; runtime audit passes.

## AirLabs restored by the owner

The owner subsequently configured `AIR_LABS_API_KEY` in Vercel Production and supplied the Free plan terms: $0, personal use, 1,000 queries/month, Real-Time Flights and Live Schedules with limited data. Hosted AirLabs enrichment is restored alongside Aviationstack. Both use the existing private store with separate documents and counters; no new storage resource or paid subscription is needed. AirLabs is limited to 900 attempts in 31 days and one attempt/hour. Aviationstack retains its original document, counter and 12-hour spacing. Route evidence is merged only after the existing identity, freshness and timing gates; missing free fields remain unknown and contradictions remain conflicts. AirLabs altitude/speed fields are not mixed into the ADSB.lol detector. Standalone SQLite collection remains Aviationstack-only in this release.
