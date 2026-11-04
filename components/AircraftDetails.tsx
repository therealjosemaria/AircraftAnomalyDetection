'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyze, displayState, type Aircraft, type Observation } from '../lib/telemetry';
import { mergeLive } from '../lib/live';
import { distanceKm, validCoordinates, type Place } from '../lib/nearby';
import { closestPass, metricDistance, altitudeMetres, speedKmh } from '../lib/approach';
const FlightMap = dynamic(() => import('./FlightMap'), {
  ssr: false,
  loading: () => <div className="map map-loading">Loading map…</div>,
});
const fmt = (n: number | null | undefined) =>
  n == null ? '—' : Math.round(n).toLocaleString('en-AU');
const labels = {
  collecting: 'Tracking',
  normal: 'Tracking',
  stale: 'Updates delayed',
  context: 'Unusual movement',
  watch: 'Fast descent',
  severe: 'Very fast descent',
};
export default function AircraftDetails({ icao }: { icao: string }) {
  const [aircraft, setAircraft] = useState<Aircraft | null>(null),
    [error, setError] = useState(''),
    [now, setNow] = useState(0);
  const [nearbyLocation, setNearbyLocation] = useState<Place | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('nearby-return-place');
      const saved = raw ? JSON.parse(raw) : null,
        p = saved?.place ?? saved;
      setNearbyLocation(
        p && validCoordinates(p.lat, p.lon) && typeof p.name === 'string' ? p : null,
      );
    } catch {
      setNearbyLocation(null);
    }
  }, [icao]);
  const history = useRef(new Map<string, Observation[]>());
  const noSelect = useCallback(() => {}, []);
  useEffect(() => {
    setNow(Date.now() / 1000);
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false,
      timer: ReturnType<typeof setTimeout>;
    setAircraft(null);
    setError('');
    history.current.clear();
    async function update() {
      try {
        const r = await fetch(`/api/aircraft/${icao}`, { signal: controller.signal });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'Aircraft unavailable');
        if (!disposed) {
          if (body.aircraft) {
            setAircraft(mergeLive(history.current, [body.aircraft], body.clock)[0]);
            setError('');
          } else setError('No recent airborne position is available for this aircraft.');
        }
      } catch (e) {
        if (!disposed) setError(e instanceof Error ? e.message : 'Aircraft updates delayed');
      } finally {
        if (!disposed) timer = setTimeout(update, 10000);
      }
    }
    void update();
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [icao]);
  const p = aircraft?.observation,
    analysis = analyze(aircraft?.history ?? [], now),
    state = displayState(analysis);
  const mapHistory = (aircraft?.history ?? []).reduce<Observation[]>((segment, point) => {
    if (segment.length && point.time - segment.at(-1)!.time > 90) return [point];
    return [...segment, point];
  }, []);
  const distance = p && nearbyLocation ? distanceKm(p, nearbyLocation) : null;
  const pass = p && nearbyLocation ? closestPass(p, nearbyLocation, now) : null;
  const route = aircraft?.route,
    age = p ? Math.max(0, now - p.time) : null;
  return (
    <main className="aircraft-page">
      <Link className="aircraft-back" href="/nearby">
        ← Nearby
      </Link>
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
      <section className="workspace">
        <div className="map-panel">
          <div className="panel-toolbar">
            <span>{p ? `${fmt(age)}s since position` : 'Connecting…'}</span>
            <span>{p?.callsign ?? icao.toUpperCase()}</span>
          </div>
          <FlightMap
            history={mapHistory}
            aircraft={aircraft ? [aircraft] : []}
            selected={icao}
            onSelect={noSelect}
            forecast={null}
            state={state}
            route={route}
            nearbyLocation={nearbyLocation ?? undefined}
            focusId={p ? icao : ''}
          />
        </div>
        <aside className="detail-panel">
          <div className="aircraft-heading">
            <div>
              <h1>{p?.registration ?? icao.toUpperCase()}</h1>
              <p>{p?.aircraftType ?? '—'}</p>
              <p className="route-summary">
                {route?.departure && route.arrival
                  ? `${route.departure.iata ?? route.departure.icao ?? '—'} → ${route.arrival.iata ?? route.arrival.icao ?? '—'}`
                  : 'Route unavailable'}
              </p>
            </div>
          </div>
          <div className={`state-box ${state}`} role="status">
            <span className="state-dot" />
            <strong>{p ? labels[state] : 'Waiting for aircraft'}</strong>
          </div>
          <div className="metrics">
            <div>
              <span>Altitude</span>
              <strong>
                {fmt(altitudeMetres(p?.baroFt))}
                <small> m</small>
              </strong>
            </div>
            <div>
              <span>Speed</span>
              <strong>
                {fmt(speedKmh(p?.speedKt))}
                <small> km/h</small>
              </strong>
            </div>
            <div>
              <span>Direction</span>
              <strong>
                {fmt(p?.trackDeg)}
                <small> °</small>
              </strong>
            </div>
            <div>
              <span>Callsign</span>
              <strong className="aircraft-callsign">{p?.callsign ?? '—'}</strong>
            </div>
            {nearbyLocation && (
              <>
                <div className="proximity-cell">
                  <span>Distance</span>
                  <strong>{metricDistance(distance)}</strong>
                  <small>From your selected location</small>
                </div>
                <div className="proximity-cell">
                  <span>Closest pass</span>
                  <strong>{pass ? `≈ ${metricDistance(pass.distanceKm)}` : '—'}</strong>
                  <small>{pass ? 'Current track · next 10 min' : 'More motion data needed'}</small>
                </div>
              </>
            )}
          </div>
          {p && (
            <div className="aircraft-position">
              <span>
                {p.lat.toFixed(5)}, {p.lon.toFixed(5)}
              </span>
              <span>ICAO {icao.toUpperCase()}</span>
            </div>
          )}
        </aside>
      </section>
      <div className="data-source-note">
        <details className="data-details">
          <summary>About this aircraft</summary>
          <p>
            Positions:{' '}
            <a href="https://www.adsb.lol/docs/open-data/api/" target="_blank" rel="noreferrer">
              ADSB.lol / ODbL 1.0
            </a>
            . Altitude is pressure altitude displayed in metres; speed is ground speed in km/h.
            Source records retain feet and knots. A line joins observations collected while this
            page is open. Reception gaps or missing fields do not establish an emergency. Airport
            routes use previously matched metadata when available, not a filed flight plan.
          </p>
          {nearbyLocation && (
            <p>
              Distances are horizontal distances from the location selected in Nearby. Closest pass
              projects the latest observed ground speed and direction over the next 10 minutes,
              accounting for position age. It assumes continued motion, updates with new telemetry
              and is not a promise of flying overhead. Turns, approaches or routing changes can
              change it. Missing or stale motion data suppresses the estimate. A dashed airport line
              is approximate context, not the path used to guarantee a pass.
            </p>
          )}
        </details>
      </div>
    </main>
  );
}
