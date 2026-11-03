import { fromFile } from 'geotiff';
import type Database from 'better-sqlite3';
import { finite, type Observation, type Analysis } from '../lib/telemetry';
import { publicRequest } from './http';

let imagePromise: ReturnType<typeof loadGeoid> | undefined;
async function loadGeoid() {
  const tiff = await fromFile('data/research/egm96_15.tif');
  return tiff.getImage();
}
export async function geoidMetres(lat: number, lon: number) {
  const image = await (imagePromise ??= loadGeoid());
  const [originX, originY] = image.getOrigin(),
    [dx, dy] = image.getResolution();
  const x = Math.max(0, Math.min(image.getWidth() - 1, Math.round((lon - originX) / dx)));
  const y = Math.max(0, Math.min(image.getHeight() - 1, Math.round((lat - originY) / dy)));
  const pixels = await image.readRasters({
    window: [x, y, x + 1, y + 1],
    samples: [0],
    interleave: true,
  });
  const value = Number(pixels[0]);
  if (!finite(value)) throw new Error('Geoid grid unavailable');
  return value;
}

let busy = false,
  lastCall = 0;
export async function terrain(db: Database.Database, locations: { lat: number; lon: number }[]) {
  const key = (p: { lat: number; lon: number }) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  const read = db.prepare('SELECT elevation FROM terrain WHERE key=?');
  const values = locations.map(
    (p) => (read.get(key(p)) as { elevation: number } | undefined)?.elevation ?? null,
  );
  const missing = locations.filter((_, i) => values[i] === null);
  if (!missing.length) return values as number[];
  if (busy || Date.now() - lastCall < 1100)
    throw new Error('Terrain lookup is busy; try again shortly');
  const day = new Date().toISOString().slice(0, 10);
  const count =
    (
      db.prepare('SELECT count FROM terrain_budget WHERE day=?').get(day) as
        | { count: number }
        | undefined
    )?.count ?? 0;
  if (count >= 950)
    throw new Error('Daily terrain lookup budget reached; cached terrain remains available');
  busy = true;
  lastCall = Date.now();
  db.prepare(
    'INSERT INTO terrain_budget(day,count) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET count=count+1',
  ).run(day);
  try {
    const response = await publicRequest(
      `https://api.opentopodata.org/v1/srtm90m?locations=${missing.map(key).join('|')}`,
    );
    if (!response.ok) throw new Error(`Terrain provider HTTP ${response.status}`);
    const json = await response.json();
    if (json.status !== 'OK' || json.results?.length !== missing.length)
      throw new Error('Terrain response incomplete');
    const write = db.prepare('INSERT OR REPLACE INTO terrain(key,elevation) VALUES (?,?)');
    for (let i = 0; i < missing.length; i++) {
      const elevation = json.results[i].elevation;
      if (!finite(elevation)) throw new Error('Terrain is missing at this location');
      write.run(key(missing[i]), elevation);
    }
    return locations.map((p) => (read.get(key(p)) as { elevation: number }).elevation);
  } finally {
    busy = false;
  }
}

export async function estimate(db: Database.Database, p: Observation, a: Analysis) {
  if (
    p.geomFt === null ||
    a.rateFpm === null ||
    a.rateFpm >= -300 ||
    p.speedKt === null ||
    p.trackDeg === null
  )
    return {
      available: false,
      reason: 'Need GNSS altitude, descent history, ground speed and track',
    };
  if (p.positionAge > 20) return { available: false, reason: 'Position is stale' };
  const n = await geoidMetres(p.lat, p.lon);
  const heightM = p.geomFt * 0.3048 - n;
  const samples = Array.from({ length: 31 }, (_, i) => {
    const seconds = i * 5,
      d = (p.speedKt! * 0.514444 * seconds) / 6371000,
      theta = (p.trackDeg! * Math.PI) / 180,
      phi = (p.lat * Math.PI) / 180,
      lambda = (p.lon * Math.PI) / 180;
    const lat = Math.asin(
      Math.sin(phi) * Math.cos(d) + Math.cos(phi) * Math.sin(d) * Math.cos(theta),
    );
    const lon =
      lambda +
      Math.atan2(
        Math.sin(theta) * Math.sin(d) * Math.cos(phi),
        Math.cos(d) - Math.sin(phi) * Math.sin(lat),
      );
    return { lat: (lat * 180) / Math.PI, lon: (lon * 180) / Math.PI, seconds };
  });
  const elevations = await terrain(db, samples);
  const verticalMps = (Math.abs(a.rateFpm) * 0.3048) / 60;
  const scenarios = [0.8, 1, 1.2].map((factor) => {
    for (let i = 1; i < samples.length; i++) {
      const previousClearance =
        heightM - verticalMps * factor * samples[i - 1].seconds - elevations[i - 1];
      const clearance = heightM - verticalMps * factor * samples[i].seconds - elevations[i];
      if (previousClearance <= 0) return null;
      if (clearance <= 0) {
        const fraction = previousClearance / (previousClearance - clearance),
          before = samples[i - 1],
          after = samples[i];
        return {
          seconds: before.seconds + fraction * 5,
          lat: before.lat + (after.lat - before.lat) * fraction,
          lon: before.lon + (after.lon - before.lon) * fraction,
        };
      }
    }
    return null;
  });
  return {
    available: !!scenarios[1],
    reason: scenarios[1] ? null : 'No terrain intersection within the 150 second forecast horizon',
    central: scenarios[1],
    scenarios: scenarios.filter((x) => x !== null),
    groundMetres: elevations[0],
    geoidMetres: n,
    observationTime: p.time,
    basis: 'GNSS − EGM96 geoid; SRTM90 terrain; pressure-altitude descent slope',
    assumption:
      'Constant ground track and speed; descent rate sensitivity ±20%. Illustrative corridor, not a probability region.',
  };
}
