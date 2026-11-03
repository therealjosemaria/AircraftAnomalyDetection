import { analyze, append, classify, type Aircraft, type Observation } from './telemetry';

// Session-local evidence is real telemetry only; Vercel instances need no durable memory.
export function mergeLive(
  history: Map<string, Observation[]>,
  incoming: Aircraft[],
  clock: number,
): Aircraft[] {
  for (const aircraft of incoming) {
    let points = history.get(aircraft.observation.icao) ?? [];
    for (const point of [...aircraft.history, aircraft.observation].sort((a, b) => a.time - b.time))
      points = append(points, point);
    history.set(aircraft.observation.icao, points);
  }
  for (const [icao, points] of history) if (clock - points.at(-1)!.time > 600) history.delete(icao);
  return [...history].map(([icao, points]) => ({
    observation: points.at(-1)!,
    history: points,
    analysis: analyze(points, clock),
    classification: classify(points.at(-1)!.aircraftType),
    route: incoming.find((a) => a.observation.icao === icao)?.route,
    forecast: incoming.find((a) => a.observation.icao === icao)?.forecast ?? null,
  }));
}
