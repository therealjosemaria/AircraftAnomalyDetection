import type { Metadata } from 'next';
import { NEARBY_RADIUS_KM } from '../../lib/nearby';
export const metadata: Metadata = { title: 'How it works · Aircraft Anomaly Detection' };
export default function HowItWorks() {
  return (
    <main className="info-page">
      <h1>How it works</h1>
      <div className="steps-grid">
        <article className="info-card">
          <span className="step-icon" aria-hidden="true">
            ↗
          </span>
          <h2>Explore the map</h2>
          <p>
            Home shows available aircraft across Australia, New Zealand and Southeast Asia. Nearby
            lets you search locations worldwide, wherever tracking data is available.
          </p>
        </article>
        <article className="info-card">
          <span className="step-icon" aria-hidden="true">
            ↘
          </span>
          <h2>Open an aircraft</h2>
          <p>
            Select a plane to see its identity, altitude, speed and direction. In Nearby, selecting
            a plane opens its own page with a live map and available flight details.
          </p>
        </article>
        <article className="info-card">
          <span className="step-icon" aria-hidden="true">
            ⌖
          </span>
          <h2>Look near an address</h2>
          <p>
            Nearby counts aircraft observed within {NEARBY_RADIUS_KM} km and builds recorded history
            while the location is viewed. The six-hour estimate appears only after enough comparable
            observations have accumulated.
          </p>
        </article>
      </div>
      <p className="info-note">
        A flagged anomaly is a change worth reviewing, not a confirmed emergency.
      </p>
    </main>
  );
}
