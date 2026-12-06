import { inject } from '@vercel/analytics';

// Inject Vercel Web Analytics once on the storefront.
inject();

// The storefront uses hash-based routes, which the vanilla inject() helper
// does not automatically detect. Send a pageview whenever the in-app route changes.
window.addEventListener('hashchange', () => {
  if (typeof window.va === 'function') {
    window.va('pageview', {
      url: window.location.pathname + window.location.search + window.location.hash,
    });
  }
});
