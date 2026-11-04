'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyze, type Aircraft, type Observation, displayState } from '../lib/telemetry';
import { mergeLive } from '../lib/live';
const FlightMap = dynamic(() => import('../components/FlightMap'), {
  ssr: false,
  loading: () => <div className="map map-loading">Loading map…</div>,
});
const time = (value: number) => new Date(value * 1000).toISOString().slice(11, 19);
const fmt = (value: number | null | undefined) =>
  value == null ? '—' : Math.round(value).toLocaleString('en-AU');
const labels = {
  context: 'Unusual movement',
  collecting: 'Tracking',
  normal: 'Tracking',
  watch: 'Fast descent',
  severe: 'Very fast descent',
  stale: 'Updates delayed',
};
type Live = {
  aircraft: Aircraft[];
  lastSuccess: number | null;
  lastError: string | null;
  polls: number;
  interval: number;
  region: { name: string };
  clock: number;
};

export default function Home() {
  const [error, setError] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [selected, setSelected] = useState(''),
    [now, setNow] = useState(0);
  const liveHistory = useRef(new Map<string, Observation[]>());
  useEffect(() => {
    setNow(Date.now() / 1000);
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>,
      disposed = false;
    async function refresh() {
      try {
        const r = await fetch('/api/live', { signal: controller.signal });
        if (!r.ok) throw new Error('Live data is unavailable. Retrying shortly.');
        const snapshot: Live = await r.json();
        setLive({
          ...snapshot,
          aircraft: mergeLive(liveHistory.current, snapshot.aircraft, snapshot.clock),
        });
        setError('');
      } catch (e) {
        if (!disposed) setError(e instanceof Error ? e.message : 'Live request failed');
      } finally {
        if (!disposed) timer = setTimeout(refresh, 10000);
      }
    }
    void refresh();
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  const ranked = useMemo(
    () =>
      [...(live?.aircraft ?? [])].sort((a, b) => {
        const rank = { severe: 0, watch: 1, context: 2, normal: 3, collecting: 4, stale: 5 };
        return (
          rank[displayState(a.analysis)] - rank[displayState(b.analysis)] ||
          (a.observation.registration ?? a.observation.icao).localeCompare(
            b.observation.registration ?? b.observation.icao,
          )
        );
      }),
    [live?.aircraft],
  );
  const liveSelected = ranked.find((a) => a.observation.icao === selected);
  const history = liveSelected?.history ?? [];
  const p = history.at(-1),
    clock = now;
  const historyCutoff = Math.floor(clock / 10) * 10 - 300;
  const mapHistory = useMemo(
    () => history.filter((point) => point.time >= historyCutoff),
    [history, historyCutoff],
  );
  const analysis = useMemo(() => analyze(history, clock), [history, clock]);
  const select = useCallback((icao: string) => {
    setSelected(icao);
  }, []);
  const validForecast =
    analysis.state !== 'stale' && p
      ? ([liveSelected?.forecast].find(
          (value) => value?.observationTime && Math.abs(value.observationTime - p.time) <= 15,
        ) ?? null)
      : null;
  const currentId = p?.registration ?? p?.icao ?? 'Select aircraft';
  const noData = !live?.lastSuccess || now - live.lastSuccess > 60;
  return (
    <main>
      <h1 className="sr-only">Live aircraft monitoring</h1>
      {error && (
        <div className="notice" role="status">
          {error}
        </div>
      )}
      <section className="workspace">
        <div className="map-panel">
          <div className="panel-toolbar">
            <span>Live</span>
            <span className="map-date">{live?.aircraft.length ?? 0} aircraft</span>
          </div>
          <FlightMap
            history={mapHistory}
            aircraft={live?.aircraft ?? []}
            selected={p?.icao ?? ''}
            onSelect={select}
            forecast={validForecast}
            state={displayState(analysis)}
            route={selected ? liveSelected?.route : undefined}
            focusId={selected}
          />
        </div>
        <aside className="detail-panel">
          {liveSelected ? (
            <>
              <button className="text-button overview-button" onClick={() => select('')}>
                ← Overview
              </button>
              <div className="aircraft-heading">
                <div>
                  <h2>{currentId}</h2>
                  <p>{p?.aircraftType === 'LJ60' ? 'Learjet 60' : (p?.aircraftType ?? '—')}</p>
                  {selected && (
                    <p className="route-summary" title="Approximate airport-to-airport route">
                      {liveSelected?.route?.departure && liveSelected.route.arrival
                        ? `${liveSelected.route.departure.iata ?? liveSelected.route.departure.icao ?? '—'} → ${liveSelected.route.arrival.iata ?? liveSelected.route.arrival.icao ?? '—'}`
                        : 'Route unavailable'}
                    </p>
                  )}
                </div>
                <span className="plane-glyph" aria-hidden="true">
                  ✈
                </span>
              </div>
              <div className={`state-box ${displayState(analysis)}`} role="status">
                <span className="state-dot" />
                <div>
                  <strong>{labels[displayState(analysis)]}</strong>
                  <small>
                    {noData
                      ? 'Updates delayed'
                      : `${fmt(Math.max(0, now - (p?.time ?? now)))}s since position`}
                  </small>
                </div>
              </div>
              <div className="metrics">
                <div>
                  <span>Altitude</span>
                  <strong>
                    {fmt(p?.baroFt)}
                    <small> ft</small>
                  </strong>
                </div>
                <div>
                  <span>Speed</span>
                  <strong>
                    {fmt(p?.speedKt)}
                    <small> kt</small>
                  </strong>
                </div>
                <div>
                  <span>Direction</span>
                  <strong>
                    {fmt(p?.trackDeg)}
                    <small> °</small>
                  </strong>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="metrics overview-metrics">
                <div>
                  <span>Aircraft tracked</span>
                  <strong>{fmt(live?.aircraft.length)}</strong>
                </div>
                <div>
                  <span>Fresh positions</span>
                  <strong>
                    {live
                      ? fmt(
                          live.aircraft.filter(
                            (a) => now - a.observation.time <= 30 && a.observation.time <= now + 5,
                          ).length,
                        )
                      : '—'}
                  </strong>
                </div>
                <div>
                  <span>Known routes</span>
                  <strong>
                    {live
                      ? fmt(
                          live.aircraft.filter(
                            (a) =>
                              a.route?.status === 'matched' && a.route.departure && a.route.arrival,
                          ).length,
                        )
                      : '—'}
                  </strong>
                </div>
                <div>
                  <span>Unusual activity</span>
                  <strong>
                    {live
                      ? fmt(
                          live.aircraft.filter(
                            (a) =>
                              now - a.observation.time <= 30 &&
                              a.observation.time <= now + 5 &&
                              ['watch', 'severe', 'context'].includes(displayState(a.analysis)),
                          ).length,
                        )
                      : '—'}
                  </strong>
                </div>
              </div>
              <p className="overview-hint">Select an aircraft on the map</p>
            </>
          )}
        </aside>
      </section>
      <section className="panel live-list">
        <p className="live-note">
          {live?.lastSuccess ? `Updated ${time(live.lastSuccess)} UTC` : 'Connecting…'}
        </p>
        {live?.lastError && (
          <p className="notice">Live updates are delayed. Retrying automatically.</p>
        )}
        <div className="aircraft-table">
          <table>
            <thead>
              <tr>
                <th>Aircraft</th>
                <th>Type</th>
                <th>Altitude</th>
                <th>Speed</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((a) => (
                <tr
                  key={a.observation.icao}
                  className={p?.icao === a.observation.icao ? 'selected' : ''}
                >
                  <td>
                    <button onClick={() => select(a.observation.icao)}>
                      {a.observation.registration ?? a.observation.icao}
                    </button>
                  </td>
                  <td>{a.observation.aircraftType ?? 'Unknown'}</td>
                  <td>{fmt(a.observation.baroFt)} ft</td>
                  <td>{fmt(a.observation.speedKt)} kt</td>
                  <td>
                    {now - a.observation.time > 30
                      ? 'Telemetry stale'
                      : labels[displayState(a.analysis)]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!ranked.length && <p className="empty">Waiting for aircraft…</p>}
        </div>
      </section>
      <div className="data-source-note">
        <details className="data-details">
          <summary>About this data</summary>
          <ul>
            {[...analysis.contextFlags, ...analysis.reasons].map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <p>
            Overview counts cover the delivered feed, including aircraft outside the current map
            view. Fresh positions are no more than 30 seconds old. Known routes require matched
            departure and destination data. Positions come from current public telemetry. Some
            aircraft and fields may be missing or stale. Flight type and expected destination are
            not always known. Unusual movement is not a confirmed emergency.
          </p>
          <p>
            Dashed airport-to-airport routes show approximate geographic context, not a filed flight
            plan. Solid lines show observed tracks. Ground estimates assume constant motion. The
            shaded line shows ±20% descent-rate sensitivity, not the probability of impact. GPS is
            corrected to the terrain datum; reported altitude can freeze during a descent.
          </p>
          <div>
            <a
              href="https://www.adsb.lol/docs/open-data/historical/"
              target="_blank"
              rel="noreferrer"
            >
              Data: ADSB.lol / ODbL 1.0 ↗
            </a>
            <a
              href="https://www.ntsb.gov/investigations/Pages/ERA27MA026.aspx"
              target="_blank"
              rel="noreferrer"
            >
              NTSB investigation ↗
            </a>
            <a
              href="https://www.flightradar24.com/blog/flight-tracking-news/major-incident/learjet-60-crashes-near-west-palm-beach-florida/"
              target="_blank"
              rel="noreferrer"
            >
              Incident reference ↗
            </a>
          </div>
        </details>
      </div>
    </main>
  );
}
