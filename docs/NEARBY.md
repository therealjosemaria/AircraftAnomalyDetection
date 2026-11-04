# Nearby: address-based aircraft observations

The owner requested a separate tab, keeping Home focused on live telemetry. Nearby has an explicit address/coordinate field, a location map and three cells: Now, Next 6 hours and Last 7 days. The name Aircraft Anomaly Detection is unchanged.

## Data and collection boundary

Nearby requests a 28 nautical-mile circle (about 51.9 km) around the selected location, allowing a margin for rounded query coordinates, then applies an exact selected-radius surface-distance filter (1–50 km, default 50) to fresh source positions. It includes all delivered aircraft types. Counts and map markers cover the same selected circle. Nearby scope is independent of Home's existing GA/business-jet query; aircraft within 50 km are not necessarily flying over the selected address.

There is no historical API/backfill. While a selected location is viewed, the browser polls once a minute. The service records at most one sample per minute into a location-specific private document in the existing approved Blob store. Concurrent visitors reuse the same minute record through conditional writes. Counts deduplicate aircraft identifiers; repeated passes by the same airframe are not separate flights in this version. One-minute sampling and receiver gaps can miss brief passes. No “all aircraft overhead” completeness is claimed.

Records used for statistics are limited to seven days and are pruned when the location is updated. Abandoned cache files do not have a scheduled deletion job yet. Continuous background collection while nobody is viewing is not deployed; an always-on collector remains necessary for a reliable uninterrupted baseline. No local/stored synthetic flight points are introduced.

## Six-hour estimate

The estimate compares six-hour windows at the same UTC start time on previous days in the rolling week. It requires at least three windows with at least 324 of 360 minutes observed. It averages the distinct recorded aircraft in those windows; the displayed historical min/max is not a confidence interval. Until that evidence exists, the UI shows “Learning this area” and no numerical estimate. The model is an uncalibrated historical baseline, not a filed route prediction. Weather, runway use, flight changes and sampling can affect future traffic.

## Address lookup and privacy

Address search and reverse lookup reuse the owner's GUMWHEEL service, backed by Geoapify. `POST /api/places` calls GUMWHEEL's `/api/place-search` for submitted addresses and `/api/place-label` for selected coordinates/map points. Both upstream endpoints were tested with the public Sydney Opera House landmark and returned real address results. Search is explicit, never sent while typing or during aircraft polling. `GUMWHEEL_PLACES_URL` optionally changes the service origin; the default is `https://www.gumwheel.com`. No credentials are copied from GUMWHEEL, and its application is unchanged.

The display formatter is reused from GUMWHEEL: it removes recognised Australian state/postcode/country suffixes while retaining street/unit information. It changes display text only; the complete selected label and original coordinates remain available. Non-Australian addresses remain intact. Map selection stays usable as coordinates if reverse lookup fails.

A private shared conditional-write throttle enforces two seconds between uncached lookups across visitors. Results are cached for 30 days in the approved private store; query text is hashed in the cache pathname. GUMWHEEL and Geoapify receive the submitted address or reverse coordinates and ordinary server request metadata. ADSB.lol receives coordinates only. API responses use no-store; Geoapify, OpenStreetMap and telemetry attribution remain visible. No new account, key, paid plan or store was created.

## Storage and validation

`lib/nearby.ts` contains distance, freshness, deduplication, rolling-window and baseline requirements. `server/nearby-store.ts` uses private reads and conditional writes under a separate nearby namespace; provider request-budget documents are untouched. The new geographic feed does not consume the metered AirLabs/Aviationstack APIs. Storage operations grow with actively viewed locations; this moderate-use implementation is not a storage-cost or public-scale guarantee.

`tests/nearby.test.ts` verifies radius/freshness filtering, seven-day expiry, deduplication and refusal to turn unobserved time into zero traffic. The tab is a new observed-history view, not historical replay or a notification/agent integration.

## Recorded flight segments

The owner subsequently requested time-filtered route reconstruction through our own server endpoints. Nearby therefore also provides Live, 24 hours and 7 days map modes. `/api/nearby-history` reads the selected location's own stored observations; it does not request historical provider data. Saved samples retain ICAO24, source measurement time, latitude/longitude degrees, pressure altitude in feet, registration/type when available and telemetry source. These are compact tuples documented by the `NearbySample` TypeScript type.

The map connects recorded points for the same airframe only when the measurement gap is at most 90 seconds; larger gaps create new segments, and single samples remain dots. It does not snap aircraft onto roads or fabricate complete airport-to-airport routes. The GUMWHEEL selection/pin/line interaction is reused as a design reference. A native selector can highlight recorded segments. At most the latest 10,000 geometry points are stored per location and returned per query; minute-level distinct-aircraft evidence remains available for seven-day statistics. Geometry pruning retains an explicit cutoff, so a query overlapping discarded samples is flagged partial; the response/UI explicitly marks partial history and offers a shorter period. The selected recording area and one-minute capture still limit coverage; this is not a complete aircraft route archive.

## Aircraft details

Clicking a live aircraft marker opens `/aircraft/{ICAO24}`. Marker clicks do not select a new search location. The page shows a live map, identity/type/callsign, pressure altitude, ground speed, direction, coordinates and route context when already matched. The single-aircraft endpoint queries ADSB.lol's documented `/v2/icao/{icao_hex}` endpoint with a strict six-hex-digit identifier and does not apply Home's aircraft-type/geographic filter. It uses the existing ten-second fetch cache, bounded freshness recovery, five-second successful-response CDN cache and original source times. No private API key is needed for this public feed.

Previously cached route records may be read and validated for the selected aircraft; opening details never reserves or consumes an AirLabs/Aviationstack request. Missing routes/positions remain unavailable. Only real samples collected while the detail page is open form the displayed track; measurement gaps over 90 seconds restart the visible segment. No historical backfill, complete route, landing ETA or impact countdown is fabricated. The dynamic aircraft path is excluded from page-view analytics by the existing approved-path filter.

The Nearby action returns to the location view. A one-use session-storage entry preserves the selected place across this navigation and is removed when restored; it is never sent to analytics. It is not an account or cross-device saved address. Recording for that area still only runs while Nearby is being viewed. Recorded-history segments keep their existing selection behavior; this detail-page entry is for live aircraft markers.

## Geographic availability

Nearby and aircraft details accept locations worldwide within the map-supported latitude range (85°S–85°N); they do not inherit Home’s Australia/New Zealand/Southeast Asia envelopes or type allowlist. Actual reception depends on the public receiver network, not a guarantee of complete global coverage. Address search now omits the former Sydney/Australia preference. A versioned search-cache namespace prevents older biased result orderings from being reused; reverse-cache behavior is unchanged. The footer Australian flag is a visual identity element, not a country coverage selector, incorporation claim or residency restriction. No paid-provider allowances are increased.

## Explicit device location

Home and Nearby provide a Use current location action backed by the browser Geolocation API. There is no automatic request, background watch or new GPS provider account. Each click requests one position (up to 12 seconds, accepting a browser-cached position up to 30 seconds old); accuracy depends on device/browser permission and reception. Home centres its existing map at the result and draws the reported accuracy radius, without expanding Home's regional/type feed. Nearby uses the same exact returned coordinates and shared reverse lookup/telemetry/history endpoints as a map selection. A generation guard discards a late GPS result if the user has since searched for or selected another location. Denial, timeout and unsupported coordinates have compact feedback; manual selection remains available. The Privacy page describes this explicit action and coordinates are not sent to analytics.

## 50 km history boundary

The owner first selected 50 km, then requested a compact radius control. Nearby now defaults to 50 km and accepts integer radii from 1 to 50 km around the selected location. This supersedes the original 1 km default across feed queries, map bounds/circle, live counts, history and the evidence-gated six-hour baseline. Geometry storage is bounded to the existing latest-10,000-point display limit; statistical minute records retain their aircraft identifiers across the rolling week. This is moderate-use Blob storage, not an unlimited archive or storage-cost guarantee.

New history uses schema version 2 with explicit `radiusKm` under `nearby/radius-{radiusKm}km-v2/{locationKey}/week-v2.json`. Capture, statistics and history queries validate that scope. The old 1 km documents remain separate and are not merged, relabelled or treated as wider-area baseline coverage. The new area's history therefore builds from genuine new observations; the estimate remains withheld until its own sufficient baseline exists. Sampling, timestamps, altitude units/datums, provider budgets and live-versus-recorded separation otherwise remain unchanged.

## Radius adjustment and shared telemetry

The Within … km button opens a compact slider with Apply. It stays centred on the current selected place and caps input at 50 km on both client and server. Adjusting/applying the radius filters the already loaded 50 km snapshot locally and reads only our stored radius-specific summary/history. It does not restart telemetry polling or trigger a new provider request. The normal one-minute poll later captures the currently applied radius. All radii reuse the same 28 NM upstream URL/data cache for that location. Map markers, circle and Now count use the applied radius; small radii do not silently display wider-area statistics.

`/api/nearby-history` accepts `hours: 0` for summary-only reads, or 24/168 for tracks. Statistics and baselines are separate for each radius; a newly selected radius can legitimately have zero observed minutes. Existing 50 km version-2 records remain usable; legacy version-1 1 km data is still separate. Returning from aircraft details restores location and radius. See [aircraft proximity policy](PROXIMITY.md) for the new aircraft-specific distance cells.
