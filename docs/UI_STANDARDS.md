# UI decisions

The owner explicitly prefers Uber and GUMWHEEL's simple, intuitive interfaces. The working screen should be understandable to someone without technical knowledge.

- Prioritize maps, compact information cells/tables and action buttons.
- Keep labels short and use everyday words. No promotional introduction, redundant titles/headings, commentary blocks or implementation explanations in the working flow.
- Let arrangement, numbers, movement and selection convey structure. Keep units and the live/replay distinction visible where essential to interpret the data.
- Put detailed source/prediction limitations in a small optional disclosure. Anomaly evidence stays available to assist inspection without becoming default body text.
- Future text inputs should use concise placeholders as the visible cue, with accessible names provided programmatically. Preserve keyboard focus, touch targets and screen-reader semantics without adding visible clutter.
- Maintain the same visual language on mobile: map, selected aircraft cells, actions and graph. Do not add mobile-only instructional paragraphs or ornamental imagery.

This is an analysis tool. Its visible anomaly state must not claim a confirmed crash or emergency. A forecast is an estimate; visual brevity does not justify hiding which data is live versus replayed or fabricating precision.

The owner also explicitly requested no prototype/draft/research branding on the site. Keep implementation status and validation limitations in project documentation; keep the working screen focused on flight data. Short estimate labels and the optional data disclosure preserve interpretation without a draft banner.

## Current live-only scope

The latest owner instruction supersedes earlier replay/Sydney-only UI requirements. Only Live is exposed. Australia, New Zealand and Southeast Asia are monitored through one global GA/business-jet batch type query followed by geographic-envelope filtering in `lib/coverage.ts`. This preserves the original aircraft-category scope; counts represent available matching telemetry rather than every aircraft in those countries. Historical fixtures and validation scripts remain offline research resources. The map initially fits the combined region. Hosted session-history and terrain/backend limitations otherwise remain unchanged.

## Aircraft selection and starting view

Start the map over Greater Sydney on desktop and mobile. Use a plane silhouette for every available aircraft, oriented by reported track when present. Keep the user's pan/zoom through live refreshes. Selection shows the observed track and, only when matched departure/destination airports have usable reference coordinates, a dashed approximate airport-to-airport route with compact airport codes. The dashed route is geographic context, not a filed flight plan or anomaly baseline. Do not invent airport endpoints for unknown routes.

The redundant “Show all aircraft” checkbox was removed: upstream ingestion already limited the delivered population, so it could not reveal additional aircraft. The list now displays every aircraft actually delivered by the feed; this does not broaden source coverage or claim every Australian flight is available.

The owner requested the small Australian flag in the shared footer, as in GUMWHEEL. Keep it discreet beside the legal links; it does not imply Australia-only coverage or assert a registered legal entity. Nearby is a worldwide geographic lookup, independent of Home’s regional monitoring scope.

The shared footer now follows GUMWHEEL's layout: centred copyright line using this project's name and the Australian flag inline, with underlined Privacy · Terms links on a separate row. Home has no “About this data” disclosure. Source attribution remains in Terms; How it works describes the actual current map, aircraft selection and Nearby behavior instead of removed chart/manual projection controls.

Current-location controls are explicit, icon-only crosshair buttons with accessible names and 44 px or larger targets. On Home, place the control immediately above the map zoom controls; it recentres the map and displays the device position/accuracy circle, without changing regional source coverage. On Nearby, place it between the address field and Search, using the existing location-selection/reverse-lookup flow. Do not prompt on arrival, continuously watch device position, add tracking events or let a delayed GPS result replace a newer manual selection. Permission failures appear as compact local feedback with a retryable button. Desktop/mobile must retain usable map controls and a clean search row.

Nearby radius is adjusted with the Within … km button and a compact slider/Apply popover, anchored to the selected location and capped at 50 km. Preserve location/radius when returning from aircraft details. Use metric readouts: distance in m/km, altitude in m and ground speed in km/h; source/internal units remain explicit and unchanged. Aircraft proximity has separate Distance and Closest pass cells, with the current-track/ten-minute assumption visible. Do not label approximate routes or projections as a confirmed future overhead flight.
