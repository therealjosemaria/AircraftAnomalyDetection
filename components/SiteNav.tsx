'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function SiteNav() {
  const path = usePathname();
  return (
    <header className="site-nav">
      <Link href="/" className="brand">
        <span>Aircraft Anomaly Detection</span>
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/" aria-current={path === '/' ? 'page' : undefined}>
          Home
        </Link>
        <Link href="/nearby" aria-current={path === '/nearby' ? 'page' : undefined}>
          Nearby
        </Link>
        <Link href="/how-it-works" aria-current={path === '/how-it-works' ? 'page' : undefined}>
          How it works
        </Link>
      </nav>
    </header>
  );
}
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-copyright">
        © 2026 Aircraft Anomaly Detection. All rights reserved.{' '}
        <span role="img" aria-label="Australia" title="Australia">
          🇦🇺
        </span>
      </div>
      <nav className="footer-legal" aria-label="Legal">
        <Link href="/privacy">Privacy</Link>
        <span aria-hidden="true">·</span>
        <Link href="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
