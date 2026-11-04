import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Privacy · Aircraft Anomaly Detection' };
export default function Privacy() {
  return (
    <main className="info-page legal-page">
      <h1>Privacy</h1>
      <div className="info-card legal-copy">
        <h2>Flight data</h2>
        <p>
          Aircraft Anomaly Detection displays publicly broadcast aircraft information supplied by
          ADSB.lol. Records can include an aircraft identifier, registration, position, altitude,
          speed and time. Live viewing history stays in browser memory and resets on reload. When
          continuous collection is enabled, collected observations and detection records are kept
          for seven days. The bundled historical flight record is retained for offline validation,
          and cached terrain data is retained for reuse.
        </p>
        <h2>Your visit</h2>
        <p>
          You do not need an account or provide a name or email address. The app does not request
          your device location and has no advertising or analytics integration. Playback choices are
          held in browser memory and reset when you reload.
        </p>
        <h2>External services</h2>
        <p>
          Your browser requests map tiles from OpenStreetMap. Those requests reveal your IP address,
          technical request headers and the map area being viewed to that provider. Telemetry and
          terrain requests are made by the service to ADSB.lol and Open Topo Data. Hosting and
          network services may process ordinary connection information when serving requests.
        </p>
        <p>
          See{' '}
          <a href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noreferrer">
            OpenStreetMap’s privacy policy
          </a>{' '}
          for its handling of map requests. Upstream public records may remain available
          independently of this app.
        </p>
      </div>
    </main>
  );
}
