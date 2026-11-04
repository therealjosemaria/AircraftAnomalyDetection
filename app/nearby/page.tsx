'use client';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useRef } from 'react';
import {
  validCoordinates,
  validNearbyRadius,
  nearbyAircraft,
  NEARBY_RADIUS_KM,
  type RecordedTrack,
  type Place,
} from '../../lib/nearby';
import { compactAddressLabel } from '../../lib/address-label';
import type { Observation } from '../../lib/telemetry';
import CurrentLocationButton, { type DeviceLocation } from '../../components/CurrentLocationButton';
const NearbyMap = dynamic(() => import('../../components/NearbyMap'), {
  ssr: false,
  loading: () => <div className="map map-loading">Loading map…</div>,
});
type Stats = {
  recordedAircraft: number;
  observedMinutes: number;
  firstRecordedAt: number | null;
  forecast: { count: number; low: number; high: number; referenceWindows: number } | null;
};
type Snapshot = {
  radiusKm: number;
  clock: number;
  aircraft: Observation[];
  context: Observation[];
  liveAvailable: boolean;
  historyAvailable: boolean;
  stats: Stats | null;
};
const EMPTY: Observation[] = [];
const shortPlace = (p: Place) =>
  compactAddressLabel({
    latitude: p.lat,
    longitude: p.lon,
    label: p.name,
    countryCode: p.countryCode,
  });
export default function Nearby() {
  const router = useRouter();
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now() / 1000);
    const t = setInterval(() => setNow(Date.now() / 1000), 5000);
    return () => clearInterval(t);
  }, []);
  const [query, setQuery] = useState(''),
    [places, setPlaces] = useState<Place[]>([]),
    [place, setPlace] = useState<Place | null>(null),
    [searching, setSearching] = useState(false),
    [error, setError] = useState(''),
    [data, setData] = useState<Snapshot | null>(null);
  const [radiusKm, setRadiusKm] = useState(NEARBY_RADIUS_KM),
    [draftRadius, setDraftRadius] = useState(NEARBY_RADIUS_KM),
    [radiusOpen, setRadiusOpen] = useState(false);
  const radiusRef = useRef(radiusKm);
  radiusRef.current = radiusKm;
  const radiusControl = useRef<HTMLDivElement>(null);
  const [summary, setSummary] = useState<{ radiusKm: number; stats: Stats } | null>(null);
  useEffect(() => {
    if (!radiusOpen) return;
    const close = (event: PointerEvent) => {
      if (!radiusControl.current?.contains(event.target as Node)) setRadiusOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRadiusOpen(false);
        radiusControl.current?.querySelector<HTMLButtonElement>('.radius-button')?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', key);
    };
  }, [radiusOpen]);
  const [mode, setMode] = useState<'live' | 'day' | 'week'>('live');
  const [tracks, setTracks] = useState<RecordedTrack[]>([]),
    [trackId, setTrackId] = useState(''),
    [historyLoading, setHistoryLoading] = useState(false),
    [partial, setPartial] = useState(false);
  const placeGeneration = useRef(0),
    locationGeneration = useRef(0);
  const searchRequest = useRef<AbortController | null>(null);
  useEffect(() => () => searchRequest.current?.abort(), []);
  const choose = useCallback((p: Place) => {
    placeGeneration.current++;
    searchRequest.current?.abort();
    setSearching(false);
    setMode('live');
    setRadiusOpen(false);
    setSummary(null);
    setTracks([]);
    setTrackId('');
    setPlace(p);
    setQuery(shortPlace(p));
    setPlaces([]);
    setData(null);
    setError('');
  }, []);
  const openAircraft = useCallback(
    (icao: string) => {
      try {
        if (place)
          sessionStorage.setItem('nearby-return-place', JSON.stringify({ place, radiusKm }));
      } catch {}
      router.push(`/aircraft/${encodeURIComponent(icao)}`);
    },
    [place, radiusKm, router],
  );
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('nearby-return-place');
      if (!saved) return;
      sessionStorage.removeItem('nearby-return-place');
      const savedState = JSON.parse(saved),
        p = savedState.place ?? savedState;
      if (p && validCoordinates(p.lat, p.lon) && typeof p.name === 'string') {
        const radius = validNearbyRadius(savedState.radiusKm)
          ? savedState.radiusKm
          : NEARBY_RADIUS_KM;
        setRadiusKm(radius);
        setDraftRadius(radius);
        choose(p);
      }
    } catch {}
  }, [choose]);
  const pickMap = useCallback(
    async (p: Place) => {
      choose(p);
      const generation = placeGeneration.current;
      try {
        const r = await fetch('/api/places', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: p.lat, lon: p.lon }),
        });
        const body = await r.json();
        if (r.ok && body.places?.[0] && generation === placeGeneration.current) {
          setPlace(body.places[0]);
          setQuery(shortPlace(body.places[0]));
        }
      } catch {
        /* The selected coordinates remain usable if reverse lookup fails. */
      }
    },
    [choose],
  );
  const requestLocation = useCallback(() => {
    locationGeneration.current = ++placeGeneration.current;
    searchRequest.current?.abort();
    setSearching(false);
  }, []);
  const useDeviceLocation = useCallback(
    (point: DeviceLocation) => {
      if (locationGeneration.current !== placeGeneration.current) return;
      void pickMap({ lat: point.lat, lon: point.lon, name: 'Current location' });
    },
    [pickMap],
  );
  async function search(e: React.FormEvent) {
    e.preventDefault();
    placeGeneration.current++;
    searchRequest.current?.abort();
    const controller = new AbortController();
    searchRequest.current = controller;
    setSearching(true);
    setError('');
    setPlaces([]);
    try {
      const r = await fetch('/api/places', {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? 'Address search unavailable');
      if (!body.places?.length)
        throw new Error('No matching address. Try a suburb or coordinates.');
      if (body.places.length === 1) choose(body.places[0]);
      else setPlaces(body.places);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : 'Address search unavailable');
    } finally {
      if (searchRequest.current === controller) setSearching(false);
    }
  }
  const latitude = place?.lat,
    longitude = place?.lon;
  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    const controller = new AbortController();
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const r = await fetch('/api/nearby', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: latitude, lon: longitude, radiusKm: radiusRef.current }),
          signal: controller.signal,
        });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'Live updates delayed');
        if (!stopped) {
          setData(body);
          setError('');
        }
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : 'Live updates delayed');
      } finally {
        if (!stopped) timer = setTimeout(update, 60000);
      }
    }
    void update();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [latitude, longitude]);
  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    const controller = new AbortController();
    setHistoryLoading(true);
    setSummary(null);
    setTracks([]);
    setTrackId('');
    setPartial(false);
    void (async () => {
      try {
        const r = await fetch('/api/nearby-history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat: latitude,
            lon: longitude,
            hours: mode === 'live' ? 0 : mode === 'day' ? 24 : 168,
            radiusKm,
          }),
          signal: controller.signal,
        });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'History unavailable');
        if (!controller.signal.aborted) {
          setSummary({ radiusKm, stats: body.stats });
          setTracks(body.tracks);
          setPartial(body.truncated);
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : 'History unavailable');
      } finally {
        if (!controller.signal.aborted) setHistoryLoading(false);
      }
    })();
    return () => controller.abort();
  }, [latitude, longitude, mode, radiusKm]);
  const stats =
    data?.radiusKm === radiusKm && data.historyAvailable
      ? data.stats
      : summary?.radiusKm === radiusKm
        ? summary.stats
        : null;
  const historyAvailable = !!stats;
  const visibleAircraft =
    data && place ? nearbyAircraft(data.context, place, data.clock, radiusKm) : EMPTY;
  const forecast = stats?.forecast;
  const liveFresh = data?.liveAvailable && now - data.clock <= 90;
  return (
    <main className="nearby-page">
      <h1 className="sr-only">Aircraft near an address</h1>
      <form onSubmit={search} className="address-search">
        <input
          aria-label="Address or latitude, longitude"
          placeholder="Enter an address"
          value={query}
          onChange={(e) => {
            placeGeneration.current++;
            setQuery(e.target.value);
          }}
          maxLength={200}
          required
          autoComplete="off"
        />
        <CurrentLocationButton onLocate={useDeviceLocation} onRequest={requestLocation} />
        <button disabled={searching} type="submit">
          {searching ? 'Searching…' : 'Search'}
        </button>
      </form>
      {places.length > 0 && (
        <div className="place-results" role="list" aria-label="Matching addresses">
          {places.map((p, i) => (
            <button key={`${p.lat},${p.lon},${i}`} title={p.name} onClick={() => choose(p)}>
              {shortPlace(p)}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
      <section className="nearby-stats" aria-label={`Aircraft within ${radiusKm} kilometres`}>
        <div>
          <span>Now</span>
          <strong>{liveFresh ? visibleAircraft.length : '—'}</strong>
          <small>
            {!place
              ? 'Choose a location'
              : !data
                ? 'Connecting…'
                : !liveFresh
                  ? 'Updates delayed'
                  : 'latest minute'}
          </small>
        </div>
        <div>
          <span>Next 6 hours</span>
          <strong>{forecast ? `≈ ${forecast.count}` : '—'}</strong>
          <small>
            {forecast
              ? `Historical range ${forecast.low}–${forecast.high}`
              : !place
                ? 'Choose a location'
                : data?.radiusKm === radiusKm && !data.historyAvailable && !summary
                  ? 'History unavailable'
                  : 'Learning this area'}
          </small>
        </div>
        <div>
          <span>Last 7 days</span>
          <strong>{historyAvailable ? stats?.recordedAircraft : '—'}</strong>
          <small>
            {historyAvailable
              ? `${stats?.observedMinutes ?? 0} ${stats?.observedMinutes === 1 ? 'minute' : 'minutes'} recorded`
              : 'Our recorded aircraft'}
          </small>
        </div>
      </section>
      <div className="nearby-history-controls">
        <div className="mode-switch" aria-label="Map time period">
          <button type="button" aria-pressed={mode === 'live'} onClick={() => setMode('live')}>
            Live
          </button>
          <button
            type="button"
            disabled={!place}
            aria-pressed={mode === 'day'}
            onClick={() => setMode('day')}
          >
            24 hours
          </button>
          <button
            type="button"
            disabled={!place}
            aria-pressed={mode === 'week'}
            onClick={() => setMode('week')}
          >
            7 days
          </button>
        </div>
        {mode !== 'live' && tracks.length > 0 && (
          <select
            aria-label="Recorded aircraft"
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
          >
            <option value="">All recorded aircraft</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.registration ?? t.icao} ·{' '}
                {new Date(t.points[0][1] * 1000).toLocaleString('en-AU', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </option>
            ))}
          </select>
        )}
      </div>
      <section className="nearby-map-panel">
        <div className="panel-toolbar">
          <div className="radius-control" ref={radiusControl}>
            <button
              type="button"
              className="radius-button"
              disabled={!place}
              aria-expanded={radiusOpen}
              onClick={() => {
                setDraftRadius(radiusKm);
                setRadiusOpen(!radiusOpen);
              }}
            >
              Within {radiusKm} km <span aria-hidden="true">⌄</span>
            </button>
            {radiusOpen && (
              <div className="radius-popover" role="group" aria-label="Search radius">
                <output htmlFor="nearby-radius">{draftRadius} km</output>
                <input
                  id="nearby-radius"
                  type="range"
                  min="1"
                  max={NEARBY_RADIUS_KM}
                  step="1"
                  value={draftRadius}
                  aria-label="Search radius"
                  onChange={(e) => setDraftRadius(Number(e.target.value))}
                />
                <div className="radius-limits">
                  <span>1 km</span>
                  <span>{NEARBY_RADIUS_KM} km</span>
                </div>
                <button
                  type="button"
                  className="radius-apply"
                  onClick={() => {
                    if (draftRadius !== radiusKm) {
                      setRadiusKm(draftRadius);
                      setSummary(null);
                      setTracks([]);
                    }
                    setRadiusOpen(false);
                    radiusControl.current
                      ?.querySelector<HTMLButtonElement>('.radius-button')
                      ?.focus();
                  }}
                >
                  Apply
                </button>
              </div>
            )}
          </div>
          <span className="map-date">
            {mode !== 'live'
              ? `${tracks.length} recorded segments`
              : data?.clock
                ? `Updated ${new Date(data.clock * 1000).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}`
                : 'Select on map'}
          </span>
        </div>
        <NearbyMap
          place={place}
          radiusKm={radiusKm}
          aircraft={visibleAircraft}
          onPick={pickMap}
          onAircraft={openAircraft}
          tracks={tracks}
          trackId={trackId}
          onTrack={setTrackId}
          historical={mode !== 'live'}
        />
        {mode !== 'live' && (historyLoading || tracks.length === 0 || partial) && (
          <div className="history-map-note" role="status">
            {historyLoading
              ? 'Loading recorded tracks…'
              : tracks.length === 0
                ? 'No recorded tracks yet'
                : partial
                  ? 'Partial history · choose a shorter period'
                  : ''}
          </div>
        )}
      </section>
      <div className="data-source-note">
        <details className="data-details">
          <summary>About these numbers</summary>
          <p>
            Counts cover distinct aircraft observed within {radiusKm} km, across available aircraft
            types. They are not a count of every flight or a noise measurement. Reception gaps and
            one-minute sampling can miss brief passes.
          </p>
          <p>
            Recorded lines connect saved GPS samples. Gaps over 90 seconds are separate segments;
            isolated samples are dots. These are partial observations, not complete
            airport-to-airport routes.
          </p>
          <p>
            History builds while someone is viewing this location, rolls off after seven days and
            does not backfill earlier activity. The six-hour estimate needs at least three
            comparable historical windows with 90% of their minutes recorded. It averages recorded
            traffic; the displayed range is the historical minimum and maximum, not a confidence
            interval. Weather and runway changes can alter future traffic.
          </p>
          <p>
            Address searches are sent to the GUMWHEEL location service and its Geoapify provider
            when you press Search or select a map point. Coordinates are used for reverse lookup;
            full addresses and GPS coordinates stay intact behind the shorter display. Results and
            location statistics are cached privately.
          </p>
          <p>
            Search:{' '}
            <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">
              Geoapify
            </a>{' '}
            · Data:{' '}
            <a href="https://www.adsb.lol/docs/open-data/api/" target="_blank" rel="noreferrer">
              ADSB.lol
            </a>{' '}
            ·{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>
          </p>
        </details>
      </div>
    </main>
  );
}
