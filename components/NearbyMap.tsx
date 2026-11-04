'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { NEARBY_RADIUS_KM, type RecordedTrack, type Place } from '../lib/nearby';
import type { Observation } from '../lib/telemetry';
export default function NearbyMap({
  place,
  radiusKm = NEARBY_RADIUS_KM,
  aircraft,
  onPick,
  onAircraft,
  tracks = [],
  trackId = '',
  onTrack,
  historical = false,
}: {
  place: Place | null;
  radiusKm?: number;
  aircraft: Observation[];
  onPick: (p: Place) => void;
  onAircraft: (icao: string) => void;
  tracks?: RecordedTrack[];
  trackId?: string;
  onTrack?: (id: string) => void;
  historical?: boolean;
}) {
  const element = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    layer = useRef<L.LayerGroup | null>(null),
    pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!element.current) return;
    const m = L.map(element.current, { zoomControl: false, scrollWheelZoom: false }).setView(
      [-33.87, 151.21],
      11,
    );
    m.fitBounds(L.latLng(-33.87, 151.21).toBounds(NEARBY_RADIUS_KM * 2000), {
      padding: [15, 15],
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) =>
      pick.current({
        lat: e.latlng.lat,
        lon: e.latlng.lng,
        name: `${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}`,
      }),
    );
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    const observer = new ResizeObserver(() => m.invalidateSize({ pan: false }));
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  const latitude = place?.lat,
    longitude = place?.lon;
  useEffect(() => {
    if (!map.current || latitude === undefined || longitude === undefined) return;
    map.current.fitBounds(L.latLng(latitude, longitude).toBounds(radiusKm * 2000), {
      animate: false,
      padding: [15, 15],
    });
  }, [latitude, longitude, radiusKm]);
  useEffect(() => {
    const group = layer.current;
    if (!group) return;
    group.clearLayers();
    if (place) {
      L.circle([place.lat, place.lon], {
        radius: radiusKm * 1000,
        color: '#111827',
        weight: 1,
        fillOpacity: 0.04,
      }).addTo(group);
      L.circleMarker([place.lat, place.lon], {
        radius: 5,
        color: '#fff',
        weight: 2,
        fillColor: '#111827',
        fillOpacity: 1,
      })
        .bindTooltip('Selected location')
        .addTo(group);
    }
    if (historical) {
      for (const track of tracks) {
        const active = !trackId || trackId === track.id;
        const label = document.createElement('span');
        label.textContent = track.registration ?? track.icao;
        const positions = track.points.map((p) => [p[2], p[3]] as [number, number]);
        if (positions.length > 1)
          L.polyline(positions, {
            color: active ? '#111827' : '#94a3b8',
            weight: trackId === track.id ? 4 : 2,
            opacity: active ? 0.85 : 0.35,
            bubblingMouseEvents: false,
          })
            .on('click', () => onTrack?.(track.id))
            .bindTooltip(label)
            .addTo(group);
        const last = positions.at(-1);
        if (last)
          L.circleMarker(last, {
            radius: active ? 4 : 2,
            color: active ? '#111827' : '#94a3b8',
            weight: 1,
            fillOpacity: 0.8,
            bubblingMouseEvents: false,
          })
            .on('click', () => onTrack?.(track.id))
            .bindTooltip(label)
            .addTo(group);
      }
    }
    for (const p of historical ? [] : aircraft) {
      const icon = L.divIcon({
        className: 'aircraft-marker',
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        html: `<span style="transform:rotate(${Number.isFinite(p.trackDeg) ? p.trackDeg : 0}deg);color:#334155"><svg viewBox="0 0 32 34" aria-hidden="true"><path d="M16 2L19 12L29 19V22L19 19V27L22 30V32L16 29L10 32V30L13 27V19L3 22V19L13 12Z" fill="currentColor" stroke="white" stroke-width="1.1"/></svg></span>`,
      });
      const label = document.createElement('span');
      label.textContent = p.registration ?? p.callsign ?? p.icao;
      L.marker([p.lat, p.lon], {
        icon,
        title: label.textContent,
        alt: label.textContent,
        bubblingMouseEvents: false,
      })
        .on('click', () => onAircraft(p.icao))
        .bindTooltip(label)
        .addTo(group);
    }
  }, [place, radiusKm, aircraft, tracks, trackId, onTrack, historical, onAircraft]);
  return (
    <div
      className="nearby-map map"
      ref={element}
      aria-label="Select a location to explore nearby aircraft"
    />
  );
}
