import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  analyze,
  append,
  traceObservations,
  POLICY,
  type Observation,
  type Trace,
} from '../lib/telemetry';
const trace = JSON.parse(fs.readFileSync('public/data/learjet-2026-11-01.json', 'utf8')) as Trace;
const observations = traceObservations(trace),
  last = observations.at(-1)!;
const iso = (n: number) => new Date(n * 1000).toISOString();
function evaluate(step: number) {
  let history: Observation[] = [],
    first: Observation | undefined,
    next = observations[0].time;
  for (const p of observations) {
    if (step && p.time < next) continue;
    next = p.time + step;
    history = append(history, p);
    if (!first && analyze(history).state === 'severe') first = p;
  }
  return {
    sampling: step
      ? `first available observation at least ${step}s after previous`
      : 'native archive cadence',
    firstSevere: first ? iso(first.time) : null,
    secondsBeforeLastObservation: first ? Number((last.time - first.time).toFixed(2)) : null,
  };
}
const report = {
  case: 'ERA27MA026',
  registration: trace.r,
  icao: trace.icao,
  aircraftType: trace.t,
  policy: POLICY,
  observations: observations.length,
  archiveSha256: crypto
    .createHash('sha256')
    .update(fs.readFileSync('data/research/learjet-2026-11-01.original.json.gz'))
    .digest('hex'),
  lastObservation: iso(last.time),
  results: [0, 5, 10, 20, 30].map(evaluate),
  interpretation:
    'Causal replay over provider timestamps, not a measured online detection latency. Lead intervals end at the last observation, not verified impact. Archive compression, provider latency, altitude staleness and polling phase limit inference. Thresholds are illustrative and not calibrated on a normal-flight corpus.',
};
fs.mkdirSync('docs/validation', { recursive: true });
fs.writeFileSync('docs/validation/learjet-replay.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
