'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyze, type Aircraft, type Observation, displayState } from '../lib/telemetry';
import type { Forecast } from '../components/FlightMap';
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
  collecting: 'Getting flight data',
  normal: 'No unusual descent',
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

function AltitudeChart({
  points,
  cursor,
  start,
  end,
}: {
  points: Observation[];
  cursor: number;
  start: number;
  end: number;
}) {
  const view = points.filter((p) => p.time >= start && p.time <= cursor);
  const chartElement = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(1000);
  useEffect(() => {
    if (!chartElement.current) return;
    const observer = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width));
    observer.observe(chartElement.current);
    return () => observer.disconnect();
  }, []);
  const height = 180,
    pad = 45,
    max = 40000;
  const x = (t: number) => pad + ((t - start) / (end - start || 1)) * (width - pad - 12);
  const y = (h: number) => height - 24 - (h / max) * (height - 36);
  const path = (basis: 'baroFt' | 'geomFt') =>
    view
      .filter((p) => p[basis] !== null)
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(2)} ${y(p[basis]!).toFixed(2)}`)
      .join(' ');
  return (
    <svg
      ref={chartElement}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Recorded altitude over time, barometric and GNSS shown separately"
      className="chart"
    >
      {[0, 10000, 20000, 30000, 40000].map((h) => (
        <g key={h}>
          <line x1={pad} x2={width} y1={y(h)} y2={y(h)} stroke="#e5e8e5" />
          <text x={pad - 10} y={y(h) + 4} textAnchor="end">
            {h / 1000}k
          </text>
        </g>
      ))}
      <path d={path('geomFt')} stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" fill="none" />
      <path d={path('baroFt')} stroke="#111827" strokeWidth="2.5" fill="none" />
      <line
        x1={x(cursor)}
        x2={x(cursor)}
        y1="8"
        y2={height - 24}
        stroke="#be4c2c"
        strokeDasharray="3 5"
      />
      {(width < 600 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((f) => (
        <text
          key={f}
          x={x(start + (end - start) * f)}
          y={height - 4}
          textAnchor={f === 1 ? 'end' : 'middle'}
        >
          {time(start + (end - start) * f).slice(0, 5)}
        </text>
      ))}
    </svg>
  );
}

export default function Home() {
  const [error, setError] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [selected, setSelected] = useState(''),
    [now, setNow] = useState(0);
  const [forecast, setForecast] = useState<Forecast | null>(null),
    [estimating, setEstimating] = useState(false);
  const requestId = useRef(0);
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
  const liveSelected = ranked.find((a) => a.observation.icao === selected) ?? ranked[0];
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
    setForecast(null);
    setEstimating(false);
    requestId.current++;
  }, []);
  const validForecast =
    analysis.state !== 'stale' && p
      ? ([forecast, liveSelected?.forecast].find(
          (value) => value?.observationTime && Math.abs(value.observationTime - p.time) <= 15,
        ) ?? null)
      : null;
  async function estimate() {
    if (!p) return;
    const id = ++requestId.current;
    setEstimating(true);
    setForecast(null);
    try {
      const q = `icao=${p.icao}`;
      const r = await fetch(`/api/projection?${q}`);
      const body = await r.json();
      if (id === requestId.current)
        setForecast({ ...body, observationTime: body.observationTime ?? p.time });
    } catch {
      if (id === requestId.current)
        setForecast({
          available: false,
          reason: 'Ground estimate unavailable. Try again shortly.',
          observationTime: p.time,
        });
    } finally {
      if (id === requestId.current) setEstimating(false);
    }
  }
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
              <span>Vertical speed</span>
              <strong className={analysis.state === 'severe' ? 'danger' : ''}>
                {fmt(analysis.rateFpm)}
                <small> ft/min</small>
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
          <div className="forecast">
            <div className="forecast-title">
              <span>Estimated time to ground</span>
            </div>
            <strong>
              {validForecast?.central ? `${Math.round(validForecast.central.seconds)} sec` : '—'}
            </strong>
            {validForecast && !validForecast.available && <p>{validForecast.reason}</p>}
            <button
              className="text-button"
              onClick={estimate}
              disabled={
                estimating ||
                !p ||
                analysis.rateFpm === null ||
                analysis.rateFpm >= -300 ||
                analysis.state === 'stale'
              }
            >
              {estimating ? 'Calculating…' : 'Show estimated path'}
              <span>↗</span>
            </button>
          </div>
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
                <th>Vertical rate</th>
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
                  <td>{fmt(a.analysis.rateFpm)} ft/min</td>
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
      <section className="panel altitude-panel">
        <div className="section-heading">
          <span className="muted">Altitude · feet</span>
          <div className="chart-legend">
            <span>
              <i className="legend-line" />
              Reported
            </span>
            <span>
              <i className="geom-line" />
              GPS
            </span>
          </div>
        </div>
        <AltitudeChart
          points={history}
          cursor={p?.time ?? now}
          start={(p?.time ?? now) - 300}
          end={p?.time ?? now}
        />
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
            Positions come from current public telemetry. Some aircraft and fields may be missing or
            stale. Flight type and expected destination are not always known. Unusual movement is
            not a confirmed emergency.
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
