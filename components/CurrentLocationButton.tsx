'use client';
import { useEffect, useRef, useState } from 'react';
export type DeviceLocation = { lat: number; lon: number; accuracyMeters: number };
export default function CurrentLocationButton({
  onLocate,
  onRequest,
  className = '',
}: {
  onLocate: (point: DeviceLocation) => void;
  onRequest?: () => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const generation = useRef(0),
    pending = useRef(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  function locate() {
    if (pending.current) return;
    setError('');
    if (!navigator.geolocation) {
      setError('Location is unavailable in this browser.');
      return;
    }
    const request = ++generation.current;
    pending.current = true;
    setBusy(true);
    onRequest?.();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== generation.current) return;
        pending.current = false;
        setBusy(false);
        if (
          !Number.isFinite(coords.latitude) ||
          !Number.isFinite(coords.longitude) ||
          Math.abs(coords.latitude) > 85 ||
          Math.abs(coords.longitude) > 180
        ) {
          setError('Your location is outside the supported map area.');
          return;
        }
        onLocate({
          lat: coords.latitude,
          lon: coords.longitude,
          accuracyMeters: Number.isFinite(coords.accuracy) ? Math.max(0, coords.accuracy) : 0,
        });
      },
      (failure) => {
        if (request !== generation.current) return;
        pending.current = false;
        setBusy(false);
        setError(
          failure.code === 1
            ? 'Allow location access in your browser and try again.'
            : failure.code === 3
              ? 'Finding your location took too long. Try again.'
              : 'Your location is unavailable. Try again.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }
  return (
    <div className={`location-control ${className}`}>
      <button
        className="location-button"
        type="button"
        aria-label="Use current location"
        title="Use current location"
        aria-busy={busy}
        disabled={busy}
        onClick={locate}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
        </svg>
      </button>
      {error && (
        <span className="location-message" role="status">
          {error}
        </span>
      )}
    </div>
  );
}
