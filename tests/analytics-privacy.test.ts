import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeAnalyticsEvent } from '../lib/analytics-privacy';

test('analytics keeps only approved page URLs without query or fragment', () => {
  for (const path of ['/', '/nearby', '/how-it-works', '/privacy', '/terms']) {
    assert.deepEqual(
      sanitizeAnalyticsEvent({
        type: 'pageview',
        url: `https://aircraft-anomaly-detection.vercel.app${path}?address=private&lat=secret#private`,
      }),
      {
        type: 'pageview',
        url: `https://aircraft-anomaly-detection.vercel.app${path}`,
      },
    );
  }
});

test('analytics drops private details, admin, APIs and unknown paths', () => {
  for (const path of [
    '/aircraft/private-id',
    '/nearby/private-address',
    '/admin',
    '/api/nearby',
    '/unknown',
    '/how-it-works/private',
  ]) {
    assert.equal(
      sanitizeAnalyticsEvent({
        type: 'pageview',
        url: `https://aircraft-anomaly-detection.vercel.app${path}`,
      }),
      null,
    );
  }
});

test('analytics rejects custom events and malformed URLs', () => {
  assert.equal(
    sanitizeAnalyticsEvent({
      type: 'event',
      url: 'https://aircraft-anomaly-detection.vercel.app/',
    }),
    null,
  );
  for (const url of ['bad', '/nearby', 'javascript:alert(1)', 'file:///nearby']) {
    assert.equal(sanitizeAnalyticsEvent({ type: 'pageview', url }), null);
  }
});
