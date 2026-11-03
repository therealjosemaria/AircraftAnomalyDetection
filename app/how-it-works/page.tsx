import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'How it works · Flight Observatory' };
export default function HowItWorks() {
  return (
    <main className="info-page">
      <h1>How it works</h1>
      <div className="steps-grid">
        <article className="info-card">
          <span className="step-icon" aria-hidden="true">
            ↗
          </span>
          <h2>Watch a flight</h2>
          <p>
            Choose Live for aircraft around Sydney, or Replay to follow the recorded Learjet 60
            flight. Select an aircraft to see its path and readings.
          </p>
        </article>
        <article className="info-card">
          <span className="step-icon" aria-hidden="true">
            ↘
          </span>
          <h2>See what changes</h2>
          <p>
            The map and altitude graph update together. Unusual movement, loitering and fast
            descents are highlighted as the observations arrive.
          </p>
        </article>
        <article className="info-card">
          <span className="step-icon" aria-hidden="true">
            ⌖
          </span>
          <h2>Explore the estimate</h2>
          <p>
            During a descent, choose Show estimated path. The projection uses height, speed,
            direction and terrain. It changes when the aircraft changes course or descent.
          </p>
        </article>
      </div>
      <p className="info-note">
        A flagged anomaly is a change worth reviewing, not a confirmed emergency. Replay ends at the
        last received update.
      </p>
    </main>
  );
}
