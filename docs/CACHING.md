# Shared caching and deployment checks

The production deployment is the authoritative integration environment: provider keys stay in Vercel. Public telemetry and server endpoints can be tested without exporting keys. Local numeric tests and sanitized fixtures verify algorithms; private local credentials are optional, not required for production verification. Do not copy secrets into source or share them in chat.

## Current cache boundaries

| Data                   | Shared reuse                                               | Freshness / request boundary                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home live response     | Vercel CDN, 5 seconds for successful hosted GET responses  | Original payload clock and measurement times remain; browser cache disabled; errors are not cached. No stale-while-revalidate period configured. Cache hits do not call the function.                                          |
| ADSB.lol telemetry     | Next fetch data cache, 10 seconds per exact source URL     | Bounded one-request uncached recovery for failed/stale responses, respecting Retry-After/429. This is shared provider-response caching, not a guarantee of one global request under every concurrency/failure condition.       |
| Aviationstack routes   | Private durable state plus five-minute read cache          | At most 90 attempts per rolling 31 days, at least 12 hours apart. Uncached read + conditional reservation authorizes each paid-provider request. Failures count.                                                               |
| AirLabs routes         | Separate private durable state plus five-minute read cache | At most 900 attempts per rolling 31 days, at least one hour apart. Independent reservation and budget; no reset on redeploy.                                                                                                   |
| Address/reverse lookup | Private 30-day results cache                               | Explicit requests only; shared two-second uncached throttle. No provider lookup on typing or aircraft polling.                                                                                                                 |
| Nearby history         | Private seven-day observation window                       | At most one stored minute per rounded location/radius scope; geometry retains the latest 10,000 points with explicit partial-history status; history reads use our store, not a history API. Active viewing drives collection. |

Provider reservations deliberately bypass cached authorization state. Live positions must not be cached for hours to conserve quotas: their original age still governs detection. Metadata may be reused only when its identity/time evidence remains valid. Route quotas protect spending but do not provide full fleet route coverage at these free-tier rates. The public live endpoint reports provider attempt counters and status without exposing keys.

A short CDN cache reduces repeated function/Blob work at a serving location; it is not an always-on collector or a globally serialized poller. Nearby uses POST to avoid placing searched home coordinates in cacheable URLs; its upstream fetch is shared for matching coordinates. Requests to different locations still require different geographic data. History capture and provider caches survive deploys in the approved private store, while ephemeral/CDN/fetch caches can miss or be invalidated.

## Verification and continuous monitoring

During development, verify the published browser → endpoint → provider/cache → response path, plus desktop/mobile interactions. `npm run check:production` checks public live health, source ages, provider counters and whether consecutive responses show shared cache reuse. It never reads keys or calls a metered provider directly; normal server-side budget rules still apply. A lack of HIT in one run is inconclusive (location, expiry, bypass or platform conditions can affect caching); inspect the recorded headers and clocks.

An assistant can run these checks while working, but does not keep watching after a turn ends. Unattended monitoring requires a separately configured scheduled health check or monitoring service. No external notification, new paid monitor or background collection service is activated by this change.
