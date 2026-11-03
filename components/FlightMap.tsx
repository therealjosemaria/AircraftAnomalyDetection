'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Observation, Aircraft } from '../lib/telemetry';
export type Forecast = {
  available: boolean;
  reason?: string | null;
  observationTime?: number;
  central?: { lat: number; lon: number; seconds: number } | null;
  scenarios?: { lat: number; lon: number; seconds: number }[];
  groundMetres?: number;
  basis?: string;
  assumption?: string;
};
export default function FlightMap({
  history,
  aircraft,
  selected,
  onSelect,
  forecast,
  mode,
  state,
}: {
  history: Observation[];
  aircraft: Aircraft[];
  selected: string;
  onSelect: (icao: string) => void;
  forecast: Forecast | null;
  mode: string;
  state: string;
}) {
  const element = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    layer = useRef<L.LayerGroup | null>(null);
  const modeRef = useRef('');
  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current, { zoomControl: false, scrollWheelZoom: false }).setView(
      [26.68, -80.23],
      11,
    );
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(instance);
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    map.current = instance;
    layer.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = map.current,
      group = layer.current;
    if (!instance || !group) return;
    group.clearLayers();
    if (modeRef.current !== mode) {
      instance.setView(
        mode === 'live' ? [-33.95, 151.18] : [26.68, -80.23],
        mode === 'live' ? 8 : 11,
      );
      modeRef.current = mode;
    }
    const color =
      state === 'severe'
        ? '#ba3a22'
        : state === 'watch' || state === 'context'
          ? '#a66714'
          : '#111827';
    for (const a of aircraft) {
      const p = a.observation;
      if (p.icao === selected) continue;
      const label = document.createElement('span');
      label.textContent = p.registration ?? p.icao;
      L.circleMarker([p.lat, p.lon], { radius: 4, color: '#65817a', fillOpacity: 0.6, weight: 1 })
        .on('click', () => onSelect(p.icao))
        .bindTooltip(label)
        .addTo(group);
    }
    if (history.length) {
      L.polyline(
        history.map((p) => [p.lat, p.lon] as [number, number]),
        { color, weight: 3, opacity: 0.85 },
      ).addTo(group);
      const p = history.at(-1)!;
      const icon = L.divIcon({
        className: 'aircraft-marker',
        html: `<span style="transform:rotate(${p.trackDeg ?? 0}deg);color:${color}">↑</span>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });
      const label = document.createElement('span');
      label.textContent = p.registration ?? p.icao;
      L.marker([p.lat, p.lon], { icon })
        .bindTooltip(label, { direction: 'top', offset: [0, -12] })
        .addTo(group);
      if (!instance.getBounds().pad(-0.1).contains([p.lat, p.lon]))
        instance.panTo([p.lat, p.lon], { animate: false });
      if (forecast?.available && forecast.central) {
        const c = forecast.central;
        L.polyline(
          [
            [p.lat, p.lon],
            [c.lat, c.lon],
          ],
          { color: '#ba3a22', weight: 2, dashArray: '5 7' },
        ).addTo(group);
        // Sensitivity corridor only; no statistical probability or debris radius is implied.
        const endpoints = forecast.scenarios ?? [c];
        L.polyline(
          endpoints.map((e) => [e.lat, e.lon] as [number, number]),
          { color: '#ba3a22', weight: 12, opacity: 0.17 },
        ).addTo(group);
        L.circleMarker([c.lat, c.lon], {
          radius: 7,
          color: '#ba3a22',
          fillOpacity: 0.15,
          weight: 2,
        })
          .bindTooltip('Projected terrain intersection')
          .addTo(group);
      }
    }
  }, [history, aircraft, selected, onSelect, forecast, mode, state]);
  return (
    <div
      ref={element}
      className="map"
      aria-label={
        mode === 'live'
          ? 'Live aircraft map around Sydney'
          : 'Historical Learjet flight track near Palm Beach'
      }
    />
  );
}
