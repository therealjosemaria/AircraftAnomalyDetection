import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import WebAnalytics from '../components/WebAnalytics';
import { SiteNav, SiteFooter } from '../components/SiteNav';
export const metadata: Metadata = {
  title: 'Aircraft Anomaly Detection',
  description: 'Live aircraft telemetry across Australia, New Zealand and Southeast Asia.',
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteNav />
        {children}
        <SiteFooter />
        <WebAnalytics />
      </body>
    </html>
  );
}
