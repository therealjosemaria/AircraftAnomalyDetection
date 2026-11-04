# Address-based airspace exploration

Owner discussion: 4 November 2026, Australia/Sydney. This is a researched expansion proposal; the current product name remains Aircraft Anomaly Detection. No address form, geocoding, forecast or history screen has been implemented by this document.

## Capability and time horizons

| Question                                                             | Feasibility with current sources                                                                                         | Boundary                                                                                                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which aircraft are near an address now?                              | Feasible using coordinates and fresh ADSB.lol telemetry                                                                  | Receiver/transponder coverage is incomplete. The current type allowlist omits many aircraft.                                                                         |
| Which aircraft may pass nearby in the next few minutes?              | Feasible as an experimental short-horizon trajectory estimate                                                            | Speed/track projection needs freshness gates, uncertainty and turn handling; no accuracy horizon has been validated.                                                 |
| Which airport flights are scheduled over the next several hours?     | AirLabs documents a Schedules horizon of at most 10 hours, with 50 results/page on free keys                             | Airport timetable, not an address-level flight path. Actual account fields and pagination need testing.                                                              |
| Exactly how many aircraft will cross an address over 12 or 24 hours? | Not established by the currently available feeds                                                                         | Would require a probabilistic model using schedules, observed corridors, runway/weather conditions and validation. A direct origin/destination line is insufficient. |
| How many recorded passes were nearby over the last seven days?       | Feasible if the corresponding ADSB.lol archives have suitable coverage, or from our own continuous retained observations | Needs a geographic index and completed backfill. The hosted site does not currently maintain a seven-day movement database.                                          |
| How much older history is available?                                 | Depends on actual archive days available and our retained dataset                                                        | No universal archive-retention horizon has been verified. AirLabs completed-flight metadata is not historical positional tracks.                                     |

Aviationstack's documented FlightsFuture endpoint reaches up to 12 months but requires Basic or above. It is not included in the owner's Free plan, and scheduled airport movements still do not establish future overflight of a house. No paid plan was requested or purchased.

## AirLabs production evidence

The application makes its AirLabs request inside a Vercel Production function, using `AIR_LABS_API_KEY` from the server environment. No local key copy is needed for that deployed test. The request uses `/api/v9/flight?flight_icao=<broadcast callsign>` and preserves the provider's response status/code in the shared private quota record.

Production diagnostics were rechecked: telemetry returned HTTP 200 with 120 observations; AirLabs recorded one attempt, HTTP 200 and `errorCode: not_found`. The official common-errors documentation distinguishes this from `unknown_api_key` and `expired_api_key`: the requested data was not found. It is not evidence that AirLabs returned no HTTP response.

The current implementation queries a single observed callsign, rather than discovering a catalogue of scheduled flights. The observed population includes training/private-aircraft identifiers (examples in the current feed included CHRT204, SNY10 and 9MHOT), while the single-flight endpoint expects an ICAO/IATA flight number. Such catalogue/identifier mismatches are a plausible reason for missing results. **The exact failed callsign was not persisted in the first diagnostic record**, so that particular missing record's cause cannot be proven retrospectively. The next verification should record the queried identifier and compare an identified scheduled flight with the Sydney bounding-box `/flights` feed, using the existing request budget. No hourly quota override or repeated metered probe was performed for this research.

The bulk Flights endpoint supports a bounding box and hex/registration filtering. Its free-field matrix differs from the single-flight endpoint, so a Free account's useful fields must be tested rather than inferred from marketing labels. The Historical endpoint documents completed-flight times/status, not the per-second positional history needed to count passes over an address.

## Proposed product model

1. Resolve a typed address to coordinates using an address geocoder. The current application has no street-address geocoding integration; airport lookup is not a substitute. Keep saved addresses private, and avoid sending an exact address to a telemetry provider where a geographic bounding box is sufficient.
2. Define a visible area such as within 1 km of the location, plus optional altitude/aircraft filters. “Directly above a parcel” implies precision the data does not establish.
3. Broaden ingestion to all observable relevant aircraft types before making an all-aircraft-overhead claim. The current GA/business-jet query omits much scheduled traffic and other types.
4. Count unique flight/pass events from track segments crossing the chosen area, not every telemetry sample or codeshare number. Keep distinct aircraft and repeat passes distinguishable; report coverage gaps.
5. Use fresh observed tracks for short-term nearby-pass estimates. Keep schedule-derived possibilities and historical-pattern estimates visibly distinct from observed positions. Runway usage, wind and ATC routing influence the eventual path.
6. Backfill verified historical archive days and maintain an always-on collector with spatial indexing. The hosted interface currently accumulates roughly ten minutes of session history; its private Blob state is a provider quota/route cache, not a movement archive. The standalone collector's seven-day SQLite retention only helps while that service is actually running.
7. Retain anomaly analysis as one capability within the broader address-based airspace explorer. Future 12/24-hour counts should be estimated ranges with measured calibration, not a definitive flight list. Keep naming decisions open.

## Relevant official references

- AirLabs single-flight lookup and identifier fields: https://airlabs.co/docs/flight
- AirLabs bulk geographic positions: https://airlabs.co/docs/flights
- AirLabs common errors: https://airlabs.co/docs/
- AirLabs schedules (maximum 10 hours ahead; 50/page for free keys): https://airlabs.co/docs/schedules
- AirLabs completed-flight historical metadata: https://airlabs.co/docs/historical
- Aviationstack future endpoint and paid-plan requirement: https://aviationstack.com/faq
- ADSB.lol daily track archives and ODbL terms: https://www.adsb.lol/docs/open-data/historical/
- Airservices WebTrak: https://www.airservicesaustralia.com/community/environment/aircraft-noise/webtrak/

Airservices' WebTrak already demonstrates address-based flight-path and closest-approach inspection around Sydney and other supported airports, with a documented three-minute display delay and historical trends. It excludes some aircraft and does not establish a reusable public API for this application. Its existence is useful product/reference evidence, not permission to scrape or republish its data.
