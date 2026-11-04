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
          You do not need an account or provide a name or email address. The app requests device
          location only when you press Use current location. It does not continuously track your
          device and has no advertising integration. Map selections are held in browser memory and
          reset when you reload. Nearby temporarily keeps its selected location in this tab’s
          session storage to restore it when returning from aircraft details; the temporary entry is
          removed on return. On Home, device location centres the map and shows a position marker
          with the browser-reported accuracy area. In Nearby, selected coordinates are sent through
          the same reverse lookup and aircraft/history services as a map selection. Device location
          is not sent to analytics.
        </p>
        <h2>Site analytics</h2>
        <p>
          We use Vercel Web Analytics to understand visits and page views. It does not use analytics
          cookies. Only approved page URLs are sent; query strings and fragments are removed. We do
          not send searched addresses, selected coordinates, aircraft selections or custom events to
          analytics. Vercel processes technical visit information to produce aggregate statistics.
          See{' '}
          <a
            href="https://vercel.com/docs/analytics/privacy-policy"
            target="_blank"
            rel="noreferrer"
          >
            Vercel’s analytics privacy information
          </a>
          .
        </p>
        <h2>Nearby locations</h2>
        <p>
          The Nearby tab sends a submitted address to GUMWHEEL’s location service and its Geoapify
          provider to find matching locations. Searches are not sent while you type. Search results
          are cached privately for reuse. Selecting a map point or entering coordinates sends those
          coordinates for reverse address lookup through the same service. Original coordinates are
          preserved. Location statistics contain coordinates and public aircraft identifiers, with a
          rolling seven-day statistics window. Old observation entries are pruned when that location
          is updated; inactive cache files may remain until cleanup. Collection runs while the
          location is being viewed. Your address is not sent to the flight-data provider.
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
