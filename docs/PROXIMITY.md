# Aircraft proximity and approximate routes

The owner requested approximate route context and distance from the location selected in Nearby, always in metric units. Nearby carries its temporary selected location/radius into the aircraft page using the existing one-use tab session entry. Direct aircraft links without that context do not invent a reference location. No location or aircraft identifiers are added to analytics.

## Separate measurements and predictions

**Distance** is horizontal great-circle distance from the latest received aircraft position to the selected location, displayed in metres below 1 km and kilometres otherwise. It is not slant range and does not subtract altitude from terrain.

**Closest pass** uses policy `current-track-10m-v1`: project constant reported ground speed along a great-circle continuation using the latest track as the initial bearing, over the next ten minutes. Convert knots to km/min using 1.852 km per nautical mile; use a spherical Earth radius of 6,371 km consistent with distance calculations. Account for source-position age by restricting the projected segment to now through ten minutes ahead. Compute the along-track closest point, clamp it to that finite segment and measure its horizontal distance to the selected location. The result includes policy version, horizon and relative minutes. The UI displays approximate distance and the explicit current-track/ten-minute assumption. It is recalculated as telemetry/time changes, not saved as a measured observation.

Suppress the estimate when position age exceeds 30 seconds, source time is over five seconds in the future, speed/track is missing or invalid, speed is zero, or the calculation is nonfinite/ambiguous over a half-Earth path. Position age is a proxy; speed/track have no independent freshness clock in this feed. This model is uncalibrated and cannot identify pilot intent, technical failure or promise an overhead flight. It assumes no turn, acceleration, approach change or holding pattern. It does not use nominal aircraft weight or infer a filed flight plan. The region's Next 6 hours historical baseline is a different feature with different evidence requirements.

## Route context and display

When existing AirLabs/Aviationstack metadata supplies reliably matched airport endpoints, the map already draws a dashed approximate great-circle airport-to-airport route. These APIs/integrations do not supply a verified filed trajectory for every aircraft. Missing routes remain unavailable, and metadata free-tier limits constrain enrichment coverage. Opening aircraft details reads existing route caches only; it does not authorize a new metered request. A blue selected-location marker provides context; route or aircraft/location bounds remain visible without continually resetting manual map movement.

Visible distance/altitude/speed use m/km, m and km/h. Raw positions retain source timestamps, pressure altitude in feet and speed in knots; detection thresholds, GNSS/geoid/terrain policy and recorded samples are unchanged. Metric pressure altitude is still pressure altitude, not height above the selected home.

`tests/approach.test.ts` covers a direct approach, source-age adjustment, a lateral miss, moving away, a closest point beyond the ten-minute horizon, date-line crossing, stale/missing motion suppression and known metric conversions without mutating observations. These are mathematical controls, not real-flight forecast-accuracy validation. No confirmed-overhead yes/no flag is implemented.
