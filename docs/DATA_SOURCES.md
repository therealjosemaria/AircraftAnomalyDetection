# Historical validation and data provenance

## Incident identity

The [NTSB investigation page](https://www.ntsb.gov/investigations/Pages/ERA27MA026.aspx) confirms **ERA27MA026**, event date **1 November 2026**, a Learjet 60 operated by Aurora Aviation dba Upper Jet, en route from Austin-Bergstrom to North Eleuthera, with investigation location Lake Worth Beach, Florida. Its information is preliminary and the investigation is ongoing.

[Flightradar24's original incident reconstruction](https://www.flightradar24.com/blog/flight-tracking-news/major-incident/learjet-60-crashes-near-west-palm-beach-florida/) identifies **N722BD**, describes the steep descending turn and provides downloadable data references. Its [aircraft identity page](https://www.flightradar24.com/data/aircraft/n722bd) associates N722BD with Mode-S **A9AB17**. This was cross-checked against the downloaded ADSB.lol trace's own `icao`, `r`, `t` and `desc` fields, which identify A9AB17, N722BD and LJ60 / LEARJET 60.

Provider reconstructions and videos can guide the presentation, but recorded samples drive the UI and detector. No video frame, unverified altitude annotation, reported cause or news-derived descent curve is used as a numerical fixture. No graphic impact footage is bundled. The reconstruction ends at the final received observation; there is no animated fabricated impact.

## Authentic archived record

- Direct source: [ADSB.lol trace for A9AB17, 1 November 2026](https://globe.adsb.lol/globe_history/2026/11/01/traces/17/trace_full_a9ab17.json).
- Daily archive reference: [2026-11-01 production release](https://github.com/adsblol/globe_history_2026/releases/tag/v2026.11.01-planes-readsb-prod-0). Metadata confirmed publication on 2 November and split assets of 2,000,000,000 and 1,118,588,416 bytes. Those multi-gigabyte assets were not downloaded; the individual aircraft trace was fetched instead.
- Format definition: [readsb JSON / trace documentation](https://github.com/wiedehopf/readsb/blob/dev/README-json.md).
- Raw saved bytes: `data/research/learjet-2026-11-01.original.json.gz`.
- Decoded JSON: `public/data/learjet-2026-11-01.json`. This is the original decoded payload, not a hand-created trajectory.
- Raw-byte SHA-256: `4ebab6b9897e4feefa69dcacd0065c1d353cac675f3d4da3541416cf0747dd95`.
- Samples: **1,028**. Base timestamp: `1793491200` (2026-11-01 00:00:00 UTC); row timestamps are offsets in seconds.
- Final observation: **17:49:32.750 UTC**. Pressure altitude: 8,750 ft. GNSS ellipsoidal altitude: 325 ft. These are different quantities and must not be conflated.

The pressure-altitude field stops changing near the end while GNSS altitude continues to fall; the reported descent rate also reaches a repeated extreme value. These are observed record characteristics. Neither the detector nor documentation assumes repeated reported rate is an accurate unlimited measurement. The chart preserves both altitude fields to make the discrepancy visible.

The live API has `seen_pos`, which dates the position, but not independent ages for all altitude/speed fields. The source-time assigned to a live observation is a proxy, and changing position does not prove every field is fresh. Historical traces are also a provider-produced representation of received broadcasts, not flight-recorder data or a complete record of what a live API delivered at the time.

## Terrain and altitude datum

[Open Topo Data SRTM](https://www.opentopodata.org/datasets/srtm/) supplies terrain. The MVP requests `srtm90m` with interpolated point queries; five-second spacing along the forecast ray means horizontal sampling can be much coarser than the raster's nominal resolution, particularly at high ground speed. Terrain peaks between samples may be missed.

The geoid grid is [us_nga_egm96_15.tif](https://cdn.proj.org/us_nga_egm96_15.tif), downloaded from the PROJ CDN. [PROJ-data's NGA source/license description](https://github.com/OSGeo/PROJ-data/blob/master/us_nga/us_nga_README.txt) identifies it as public domain. The implementation reads the nearest 15-arc-minute geoid grid point; future refinement can interpolate. Formula: `MSL height = GNSS ellipsoidal height − geoid undulation`. Terrain and corrected GNSS heights are expressed in metres before comparing them.

No exact impact location, precise impact timestamp, certified terrain model, aircraft mass or physical breakup model is bundled.

## License and reproducibility

The ADSB.lol database is [ODbL 1.0](https://www.adsb.lol/docs/open-data/api/). Preserve its attribution and applicable license obligations when redistributing derived/public databases. A private source repository does not change the dataset's license. OpenStreetMap attribution remains visible on the map. This project does not assert ownership over upstream telemetry, terrain, geoid grids or provider video.

Run `npm run validate:replay` to regenerate the replay result from the committed record. File hashes and retrieval URLs are in [provenance.json](validation/provenance.json). The exact network response can change if an upstream provider updates its historical data, so preserve the committed original when comparing results.

## Airport positions for route context

`data/reference/airport-locations.json` is derived from the same authentic OurAirports CSV whose SHA-256 and original retrieval time are recorded in `airport-provenance.json`. It retains unambiguous non-closed-airport IATA/ICAO coordinate lookups, rounded to five decimals. Rebuild with `python3 scripts/build-airport-countries.py /path/to/airports.csv`; the existing country table is unchanged. Data is [public domain](https://ourairports.com/data/). The reference coordinates remain server-side; only matched endpoint coordinates enter the live response. Great-circle points are a visual approximation between those airports and never enter observation history or historical validation.
