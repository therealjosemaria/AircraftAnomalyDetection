import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Terms · Aircraft Anomaly Detection' };
export default function Terms() {
  return (
    <main className="info-page legal-page">
      <h1>Terms</h1>
      <div className="info-card legal-copy">
        <h2>Using the service</h2>
        <p>
          Aircraft Anomaly Detection lets you view public aircraft observations and estimates
          calculated from them. Use the service lawfully and respect the conditions of its data
          providers.
        </p>
        <h2>Understanding the information</h2>
        <p>
          Coverage can be incomplete, delayed or unavailable. An anomaly means an observed pattern
          met a rule; it does not confirm a crash or emergency. Projected paths and times assume
          continued movement and can change substantially. The service is not a navigation, air
          traffic control or emergency response service and should not be relied on for those
          purposes.
        </p>
        <h2>Source rights</h2>
        <p>
          Aircraft data is supplied by{' '}
          <a href="https://www.adsb.lol/docs/open-data/api/" target="_blank" rel="noreferrer">
            ADSB.lol under ODbL 1.0
          </a>
          . Map data is ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>
          . Terrain and geoid inputs retain their upstream terms. Access here does not remove
          attribution or redistribution obligations.
        </p>
        <h2>Availability</h2>
        <p>
          Data sources and features may change or become unavailable. No particular coverage,
          detection outcome, prediction accuracy or availability is promised. Nothing in these terms
          excludes rights that cannot lawfully be excluded.
        </p>
      </div>
    </main>
  );
}
