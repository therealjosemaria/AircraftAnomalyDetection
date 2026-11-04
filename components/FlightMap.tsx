'use client';
import { useCallback, useEffect, useRef } from 'react';
import CurrentLocationButton, { type DeviceLocation } from './CurrentLocationButton';
import L from 'leaflet';
import type { Observation, Aircraft } from '../lib/telemetry';
import type { Place } from '../lib/nearby';
import type { RouteResolution } from '../lib/routes';
import { SYDNEY_BOUNDS, approximateRoute, mapLongitude } from '../lib/map-route';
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
  state,
  route,
  focusId,
  locate = false,
  nearbyLocation,
}: {
  history: Observation[];
  aircraft: Aircraft[];
  selected: string;
  onSelect: (icao: string) => void;
  forecast: Forecast | null;
  state: string;
  route?: RouteResolution;
  focusId: string;
  locate?: boolean;
  nearbyLocation?: Place;
}) {
  const element = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    layer = useRef<L.LayerGroup | null>(null);
  const focused = useRef('');
  const deviceLayer = useRef<L.LayerGroup | null>(null);
  const locateDevice = useCallback(
    (point: DeviceLocation) => {
      const instance = map.current;
      if (!instance) return;
      focused.current = '';
      onSelect('');
      instance.setView([point.lat, point.lon], 11, { animate: false });
      deviceLayer.current?.remove();
      const group = L.layerGroup().addTo(instance);
      if (point.accuracyMeters > 0)
        L.circle([point.lat, point.lon], {
          className: 'device-location-accuracy',
          radius: point.accuracyMeters,
          color: '#2563eb',
          weight: 1,
          fillOpacity: 0.06,
          interactive: false,
        }).addTo(group);
      L.circleMarker([point.lat, point.lon], {
        className: 'device-location-marker',
        radius: 6,
        color: '#fff',
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 1,
      })
        .bindTooltip('Your location')
        .addTo(group);
      deviceLayer.current = group;
    },
    [onSelect],
  );
  useEffect(() => {
    if (!element.current) return;
    const instance = L.map(element.current, {
      zoomControl: false,
      scrollWheelZoom: false,
      zoomSnap: 0.25,
    }).setView([-33.85, 151], 9);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(instance);
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    let userMoved = false,
      fitting = false;
    const fitSydney = () => {
      fitting = true;
      instance.fitBounds(SYDNEY_BOUNDS, { padding: [12, 12], animate: false });
      fitting = false;
    };
    fitSydney();
    instance.on('dragstart zoomstart', () => {
      if (!fitting) userMoved = true;
    });
    map.current = instance;
    layer.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => {
      instance.invalidateSize({ pan: false });
      if (!userMoved) fitSydney();
    });
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      deviceLayer.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = map.current,
      group = layer.current;
    if (!instance || !group) return;
    group.clearLayers();
    const color =
      state === 'severe'
        ? '#ba3a22'
        : state === 'watch' || state === 'context'
          ? '#a66714'
          : '#111827';
    if (nearbyLocation)
      L.circleMarker([nearbyLocation.lat, mapLongitude(nearbyLocation.lon)], {
        radius: 6,
        color: '#fff',
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 1,
      })
        .bindTooltip('Your selected location')
        .addTo(group);
    const routePoints = approximateRoute(route);
    if (routePoints) {
      L.polyline(routePoints, { color: '#64748b', weight: 2, dashArray: '6 7', opacity: 0.75 })
        .bindTooltip('Approximate airport-to-airport route')
        .addTo(group);
      for (const [airport, point] of [
        [route?.departure, routePoints[0]],
        [route?.arrival, routePoints.at(-1)!],
      ] as const) {
        const label = document.createElement('span');
        label.textContent = airport?.iata ?? airport?.icao ?? '';
        L.circleMarker(point, {
          radius: 5,
          color: '#111827',
          fillColor: '#fff',
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip(label, { permanent: true, direction: 'top', className: 'airport-code' })
          .addTo(group);
      }
    }
    if (history.length > 1) {
      L.polyline(
        history.map((p) => [p.lat, mapLongitude(p.lon)] as [number, number]),
        { color, weight: 3, opacity: 0.85 },
      )
        .bindTooltip('Observed track')
        .addTo(group);
    }
    for (const a of aircraft) {
      const p = a.observation,
        isSelected = p.icao === selected;
      const markerColor = isSelected
        ? color
        : a.analysis.state === 'severe'
          ? '#ba3a22'
          : '#334155';
      const heading = Number.isFinite(p.trackDeg) ? p.trackDeg! : 0;
      const icon = L.divIcon({
        className: `aircraft-marker${isSelected ? ' is-selected' : ''}`,
        html: `<span style="transform:rotate(${heading}deg);color:${markerColor}"><svg viewBox="0 0 32 34" aria-hidden="true"><path d="M16 2L19 12L29 19V22L19 19V27L22 30V32L16 29L10 32V30L13 27V19L3 22V19L13 12Z" fill="currentColor" stroke="white" stroke-width="1.1" stroke-linejoin="round"/></svg></span>`,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });
      const label = document.createElement('span');
      label.textContent = p.registration ?? p.callsign ?? p.icao;
      L.marker([p.lat, mapLongitude(p.lon)], {
        icon,
        title: label.textContent,
        alt: label.textContent,
        zIndexOffset: isSelected ? 1000 : 0,
      })
        .on('click', () => onSelect(p.icao))
        .bindTooltip(label, { direction: 'top', offset: [0, -12] })
        .addTo(group);
    }
    if (history.length) {
      const p = history.at(-1)!;
      if (forecast?.available && forecast.central) {
        const c = forecast.central;
        L.polyline(
          [
            [p.lat, mapLongitude(p.lon)],
            [c.lat, mapLongitude(c.lon)],
          ],
          { color: '#ba3a22', weight: 2, dashArray: '5 7' },
        ).addTo(group);
        // Sensitivity corridor only; no statistical probability or debris radius is implied.
        const endpoints = forecast.scenarios ?? [c];
        L.polyline(
          endpoints.map((e) => [e.lat, mapLongitude(e.lon)] as [number, number]),
          { color: '#ba3a22', weight: 12, opacity: 0.17 },
        ).addTo(group);
        L.circleMarker([c.lat, mapLongitude(c.lon)], {
          radius: 7,
          color: '#ba3a22',
          fillOpacity: 0.15,
          weight: 2,
        })
          .bindTooltip('Projected terrain intersection')
          .addTo(group);
      }
    }
  }, [history, aircraft, selected, onSelect, forecast, state, route, nearbyLocation]);
  useEffect(() => {
    const instance = map.current,
      p = history.at(-1);
    if (!instance || !p || !focusId) return;
    const points = approximateRoute(route);
    const key = `${focusId}:${route?.departure?.iata ?? route?.departure?.icao ?? ''}:${route?.arrival?.iata ?? route?.arrival?.icao ?? ''}:${!!points}:${nearbyLocation?.lat ?? ''}:${nearbyLocation?.lon ?? ''}`;
    if (focused.current === key) return;
    focused.current = key;
    const position: [number, number] = [p.lat, mapLongitude(p.lon)];
    if (points)
      instance.fitBounds(
        L.latLngBounds([
          ...points,
          position,
          ...(nearbyLocation
            ? [[nearbyLocation.lat, mapLongitude(nearbyLocation.lon)] as [number, number]]
            : []),
        ]),
        {
          padding: [32, 32],
          maxZoom: 8,
          animate: false,
        },
      );
    else if (nearbyLocation)
      instance.fitBounds(
        L.latLngBounds([position, [nearbyLocation.lat, mapLongitude(nearbyLocation.lon)]]),
        { padding: [32, 32], maxZoom: 11, animate: false },
      );
    else if (!instance.getBounds().pad(-0.1).contains(position))
      instance.panTo(position, { animate: false });
  }, [focusId, history, route, nearbyLocation]);
  return (
    <div className="flight-map-shell">
      <div ref={element} className="map" aria-label="Live aircraft map, starting over Sydney" />
      {locate && <CurrentLocationButton onLocate={locateDevice} className="map-location-control" />}
    </div>
  );
}
